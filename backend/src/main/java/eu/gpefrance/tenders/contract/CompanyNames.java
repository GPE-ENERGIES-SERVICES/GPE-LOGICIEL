package eu.gpefrance.tenders.contract;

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
 * A failed request gives no name and is asked again at the next collection.
 */
@Component
class CompanyNames {

	private static final Logger log = LoggerFactory.getLogger(CompanyNames.class);

	/** Well below the limit of the API, 7 requests per second. */
	private static final Duration PAUSE = Duration.ofMillis(200);

	private final JdbcTemplate jdbc;

	private final RestClient companies;

	private final Clock clock;

	CompanyNames(JdbcTemplate jdbc, RestClient.Builder builder, ApprochProperties properties, Clock clock) {
		this.jdbc = jdbc;
		this.companies = builder.clone().baseUrl(properties.companiesUrl()).build();
		this.clock = clock;
	}

	String of(String siren) {
		if (siren == null) {
			return null;
		}
		List<String> known = jdbc.queryForList("SELECT coalesce(name, '') FROM company_name WHERE siren = ?",
				String.class, siren);
		if (!known.isEmpty()) {
			return known.getFirst().isEmpty() ? null : known.getFirst();
		}
		String name;
		try {
			Thread.sleep(PAUSE);
			name = lookUp(siren);
		}
		catch (RestClientResponseException ex) {
			// The body is an HTML error page: the status is enough.
			log.warn("Name of the SIREN {} not read: HTTP {}", siren, ex.getStatusCode().value());
			return null;
		}
		catch (RestClientException ex) {
			log.warn("Name of the SIREN {} not read: {}", siren, ex.getClass().getSimpleName());
			return null;
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			return null;
		}
		jdbc.update("INSERT INTO company_name (siren, name, looked_up_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
				siren, name, java.sql.Timestamp.from(clock.instant()));
		return name;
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
