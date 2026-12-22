package eu.gpefrance.tenders.contract;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import eu.gpefrance.tenders.ClockConfiguration;
import eu.gpefrance.tenders.collect.CollectProperties;
import eu.gpefrance.tenders.collect.HttpRetry;
import eu.gpefrance.tenders.filter.DomainRules;
import eu.gpefrance.tenders.filter.FilterCriteria;
import eu.gpefrance.tenders.filter.FilterCriteriaRepository;
import tools.jackson.databind.JsonNode;

/**
 * Reads every day the contracts signed in the domains of the company from the
 * DECP export (Opendatasoft Explore v2.1, Licence Ouverte 2.0), as the other
 * open data sources: one export request, asked only for the CPV codes of the
 * domains, then the same domain rules as the tenders on the object and the CPV
 * code. What is read follows the criteria of the company, set in Paramètres:
 * its domains (all of them when none is chosen) and its departments (a
 * contract whose department is unknown is kept). A contract read again is
 * updated. Runs on its own thread: the names asked the first time take a
 * while and must not hold the collection of the tenders.
 */
@Component
public class DecpCollector {

	private static final Logger log = LoggerFactory.getLogger(DecpCollector.class);

	private static final String FIELDS = "id,acheteur_id,titulaire_id_1,objet,codecpv,montant,datenotification,"
			+ "lieuexecution_code,lieuexecution_typecode,procedure,offresrecues";

	private final DecpProperties properties;

	private final FilterCriteriaRepository criteria;

	private final CompanyNames names;

	private final JdbcTemplate jdbc;

	private final RestClient contracts;

	private final Clock clock;

	private final CollectProperties collect;

	private final ExecutorService worker = Executors.newSingleThreadExecutor(Thread.ofPlatform().name("decp").factory());

	DecpCollector(DecpProperties properties, FilterCriteriaRepository criteria, CompanyNames names, JdbcTemplate jdbc,
			RestClient.Builder builder, Clock clock, CollectProperties collect) {
		this.properties = properties;
		this.criteria = criteria;
		this.names = names;
		this.jdbc = jdbc;
		this.contracts = builder.clone().baseUrl(properties.baseUrl()).build();
		this.clock = clock;
		this.collect = collect;
	}

	@Scheduled(cron = "${decp.cron:0 0 6 * * *}", zone = "Europe/Paris")
	void daily() {
		if (properties.enabled()) {
			worker.submit(this::collectQuietly);
		}
	}

	/** The first start reads the contracts without waiting for the next morning. */
	@Scheduled(initialDelayString = "${decp.first-delay:PT2M}", fixedDelay = Long.MAX_VALUE)
	void first() {
		Integer count = jdbc.queryForObject("SELECT count(*) FROM public_contract", Integer.class);
		if (properties.enabled() && count != null && count == 0) {
			worker.submit(this::collectQuietly);
		}
	}

	private void collectQuietly() {
		try {
			int stored = collect();
			log.info("DECP: {} contracts read", stored);
		}
		catch (RuntimeException ex) {
			log.warn("DECP collection failed, tried again tomorrow", ex);
		}
	}

	/** @return the number of contracts stored or updated */
	synchronized int collect() {
		FilterCriteria current = criteria.getCurrent();
		List<String> domains = current.getActivities().isEmpty() ? DomainRules.ALL : current.getActivities();
		LocalDate since = LocalDate.ofInstant(clock.instant(), ClockConfiguration.ZONE).minusMonths(properties.months());
		JsonNode export = HttpRetry.once("DECP export", collect.retryDelay(), () -> fetch(domains, since));
		Instant now = clock.instant();
		int stored = 0;
		for (JsonNode row : export.values()) {
			DecpContract contract = DecpContract.from(row);
			if (contract == null || !inDepartments(contract, current.getDepartments())) {
				continue;
			}
			List<String> activities = DomainRules.of(contract.object(),
					contract.cpvCode() == null ? List.of() : List.of(contract.cpvCode()));
			if (activities.stream().noneMatch(domains::contains)) {
				continue;
			}
			store(contract, activities, names.of(contract.buyerSiren()), names.of(contract.winnerSiren()), now);
			stored++;
		}
		return stored;
	}

	static boolean inDepartments(DecpContract contract, List<String> departments) {
		return departments.isEmpty() || contract.department() == null || departments.contains(contract.department());
	}

	private JsonNode fetch(List<String> domains, LocalDate since) {
		String cpv = DomainRules.cpvPrefixes(domains)
			.stream()
			.map(prefix -> "startswith(codecpv,\"" + prefix + "\")")
			.collect(Collectors.joining(" or "));
		JsonNode export = contracts.get()
			.uri(uri -> uri.path("/exports/json")
				.queryParam("select", FIELDS)
				.queryParam("where", "{where}")
				.build(Map.of("where", "datenotification>=\"" + since + "\" and (" + cpv + ")")))
			.retrieve()
			.body(JsonNode.class);
		if (export == null || !export.isArray()) {
			throw new IllegalStateException("Unexpected response from the DECP: no list of contracts");
		}
		return export;
	}

	private void store(DecpContract c, List<String> activities, String buyerName, String winnerName, Instant now) {
		jdbc.update("""
				INSERT INTO public_contract (decp_id, buyer_siret, buyer_name, winner_id, winner_name, object, cpv_code,
				    amount, notified_on, department, procedure, offers_received, activities, collected_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::varchar[], ?)
				ON CONFLICT (buyer_siret, decp_id, notified_on) DO UPDATE SET
				    buyer_name = coalesce(EXCLUDED.buyer_name, public_contract.buyer_name),
				    winner_id = EXCLUDED.winner_id,
				    winner_name = coalesce(EXCLUDED.winner_name, public_contract.winner_name),
				    object = EXCLUDED.object, cpv_code = EXCLUDED.cpv_code, amount = EXCLUDED.amount,
				    department = EXCLUDED.department, procedure = EXCLUDED.procedure,
				    offers_received = EXCLUDED.offers_received, activities = EXCLUDED.activities,
				    collected_at = EXCLUDED.collected_at
				""", c.decpId(), c.buyerSiret(), buyerName, c.winnerId(), winnerName, c.object(), c.cpvCode(),
				c.amount(), c.notifiedOn(), c.department(), c.procedure(), c.offersReceived(),
				"{" + String.join(",", activities) + "}", Timestamp.from(now));
	}

}
