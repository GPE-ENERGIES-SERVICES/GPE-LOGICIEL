package eu.gpefrance.tenders.contract;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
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

	private final TransactionTemplate transaction;

	private final AtomicBoolean running = new AtomicBoolean();

	/** A failed collection is not tried again before this. */
	private static final Duration RETRY = Duration.ofHours(1);

	private Instant lastAttempt;

	private final ExecutorService worker = Executors.newSingleThreadExecutor(Thread.ofPlatform().name("decp").factory());

	DecpCollector(DecpProperties properties, FilterCriteriaRepository criteria, CompanyNames names, JdbcTemplate jdbc,
			RestClient.Builder builder, Clock clock, CollectProperties collect,
			TransactionTemplate transaction) {
		this.transaction = transaction;
		this.properties = properties;
		this.criteria = criteria;
		this.names = names;
		this.jdbc = jdbc;
		this.contracts = builder.clone().baseUrl(properties.baseUrl()).build();
		this.clock = clock;
		this.collect = collect;
	}

	/**
	 * Reads the contracts once a day, at 6:00 or as soon as the application
	 * runs again after it, then the names still missing. Checked from the start
	 * and every 10 minutes, so that nothing is lost when the machine was off.
	 */
	@Scheduled(initialDelayString = "${decp.first-delay:PT2M}", fixedDelayString = "${decp.check-interval:PT10M}")
	void check() {
		if (properties.enabled() && running.compareAndSet(false, true)) {
			worker.submit(() -> {
				try {
					catchUp();
				}
				finally {
					running.set(false);
				}
			});
		}
	}

	void catchUp() {
		Instant now = clock.instant();
		Timestamp last = jdbc.queryForObject("SELECT max(collected_at) FROM public_contract", Timestamp.class);
		if (due(last == null ? null : last.toInstant(), now)
				&& (lastAttempt == null || lastAttempt.isBefore(now.minus(RETRY)))) {
			lastAttempt = now;
			try {
				log.info("DECP: {} contracts read", collect());
			}
			catch (RuntimeException ex) {
				log.warn("DECP collection failed, tried again in an hour", ex);
			}
		}
		try {
			int read = names.fill();
			if (read > 0) {
				log.info("DECP: {} company names read", read);
			}
		}
		catch (RuntimeException ex) {
			log.warn("DECP company names not read, tried again in a few minutes", ex);
		}
	}

	/** Whether nothing was read since the last 6:00 passed, Paris time. */
	static boolean due(Instant last, Instant now) {
		ZonedDateTime since = now.atZone(ClockConfiguration.ZONE).truncatedTo(ChronoUnit.DAYS).withHour(6);
		if (since.toInstant().isAfter(now)) {
			since = since.minusDays(1);
		}
		return last == null || last.isBefore(since.toInstant());
	}

	/** @return the number of contracts stored or updated */
	synchronized int collect() {
		FilterCriteria current = criteria.getCurrent();
		List<String> domains = current.getActivities().isEmpty() ? DomainRules.ALL : current.getActivities();
		LocalDate since = LocalDate.ofInstant(clock.instant(), ClockConfiguration.ZONE).minusMonths(properties.months());
		JsonNode export = HttpRetry.once("DECP export", collect.retryDelay(), () -> fetch(domains, since));
		// All or nothing: a collection cut in the middle must not look done.
		return transaction.execute(status -> store(export, domains, current.getDepartments()));
	}

	private int store(JsonNode export, List<String> domains, List<String> departments) {
		Instant now = clock.instant();
		int stored = 0;
		for (JsonNode row : export.values()) {
			DecpContract contract = DecpContract.from(row);
			if (contract == null || !inDepartments(contract, departments)) {
				continue;
			}
			List<String> activities = DomainRules.of(contract.object(),
					contract.cpvCode() == null ? List.of() : List.of(contract.cpvCode()));
			if (activities.stream().noneMatch(domains::contains)) {
				continue;
			}
			store(contract, activities, now);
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

	private void store(DecpContract c, List<String> activities, Instant now) {
		jdbc.update("""
				INSERT INTO public_contract (decp_id, buyer_siret, winner_id, object, cpv_code,
				    amount, notified_on, department, procedure, offers_received, activities, collected_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::varchar[], ?)
				ON CONFLICT (buyer_siret, decp_id, notified_on) DO UPDATE SET
				    winner_id = EXCLUDED.winner_id,
				    winner_name = CASE WHEN EXCLUDED.winner_id = public_contract.winner_id
				        THEN public_contract.winner_name END,
				    object = EXCLUDED.object, cpv_code = EXCLUDED.cpv_code, amount = EXCLUDED.amount,
				    department = EXCLUDED.department, procedure = EXCLUDED.procedure,
				    offers_received = EXCLUDED.offers_received, activities = EXCLUDED.activities,
				    collected_at = EXCLUDED.collected_at
				""", c.decpId(), c.buyerSiret(), c.winnerId(), c.object(), c.cpvCode(),
				c.amount(), c.notifiedOn(), c.department(), c.procedure(), c.offersReceived(),
				"{" + String.join(",", activities) + "}", Timestamp.from(now));
	}

}
