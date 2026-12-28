package eu.gpefrance.tenders.contract;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import eu.gpefrance.tenders.collect.approch.ApprochProperties;
import tools.jackson.databind.JsonNode;

/**
 * The name of a company from its SIREN, asked once to the public company
 * search API of the State (the one APProch uses) and kept in company_name.
 * A failed request gives no name and is asked again a few minutes later.
 */
@Component
class CompanyNames {

	private static final Logger log = LoggerFactory.getLogger(CompanyNames.class);

	/** Well below the limit of the API, 7 requests per second. */
	private static final Duration PAUSE = Duration.ofMillis(200);

	/** After as many failures in a row, the directory is left alone until the next call. */
	private static final int MAX_FAILURES = 5;

	private final JdbcTemplate jdbc;

	private final RestClient companies;

	private final Clock clock;

	CompanyNames(JdbcTemplate jdbc, RestClient.Builder builder, ApprochProperties properties, Clock clock) {
		this.jdbc = jdbc;
		this.companies = builder.clone().baseUrl(properties.companiesUrl()).build();
		this.clock = clock;
	}

	/**
	 * Gives their names to the contracts that have none, each name kept as soon
	 * as it is read. Stops when the directory does not answer: the names still
	 * missing are asked at the next call. A company the directory does not know
	 * is asked again after a month.
	 * @return the number of names read
	 */
	int fill() {
		// In any order, so that a few refused companies never keep the others waiting.
		List<String> missing = jdbc.queryForList("""
				SELECT siren FROM (
				    SELECT left(winner_id, 9) AS siren FROM public_contract
				    WHERE winner_name IS NULL AND winner_id ~ '^[0-9]{14}$'
				    UNION SELECT left(buyer_siret, 9) FROM public_contract
				    WHERE buyer_name IS NULL AND buyer_siret ~ '^([0-9]{9}|[0-9]{14})$') s
				WHERE NOT EXISTS (SELECT 1 FROM company_name n
				                  WHERE n.siren = s.siren AND (n.name IS NOT NULL OR n.looked_up_at > ?))
				ORDER BY random()""", String.class, Timestamp.from(clock.instant().minus(Duration.ofDays(30))));
		int read = 0;
		int failures = 0;
		try {
			for (String siren : missing) {
				Thread.sleep(PAUSE);
				try {
					String name = lookUp(siren);
					jdbc.update("""
							INSERT INTO company_name (siren, name, looked_up_at) VALUES (?, ?, ?)
							ON CONFLICT (siren) DO UPDATE SET name = EXCLUDED.name, looked_up_at = EXCLUDED.looked_up_at""",
							siren, name, Timestamp.from(clock.instant()));
					failures = 0;
					if (name != null && ++read % 50 == 0) {
						apply();
					}
				}
				catch (RestClientException ex) {
					// The body may be an HTML error page: the status is enough.
					log.warn("Name of the SIREN {} not read: {}", siren, ex instanceof RestClientResponseException answer
							? "HTTP " + answer.getStatusCode().value() : ex.getClass().getSimpleName());
					if (++failures == MAX_FAILURES) {
						log.warn("The company directory does not answer: the missing names are asked again later");
						break;
					}
				}
			}
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
		apply();
		return read;
	}

	/** Writes the names known on the contracts without one. */
	private void apply() {
		jdbc.update("""
				UPDATE public_contract p SET winner_name = n.name FROM company_name n
				WHERE p.winner_name IS NULL AND n.name IS NOT NULL AND length(p.winner_id) = 14
				  AND n.siren = left(p.winner_id, 9)""");
		jdbc.update("""
				UPDATE public_contract p SET buyer_name = n.name FROM company_name n
				WHERE p.buyer_name IS NULL AND n.name IS NOT NULL AND n.siren = left(p.buyer_siret, 9)""");
	}

	private String lookUp(String siren) {
		JsonNode found = companies.get()
			.uri(uri -> uri.path("/search").queryParam("q", siren).queryParam("per_page", 1).build())
			.retrieve()
			.body(JsonNode.class);
		if (found != null) {
			for (JsonNode company : found.path("results").values()) {
				if (siren.equals(company.path("siren").asString())) {
					String name = company.path("nom_complet").asString().strip();
					return name.isEmpty() ? null : name;
				}
			}
		}
		return null;
	}

}
