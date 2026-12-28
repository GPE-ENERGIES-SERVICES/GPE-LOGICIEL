package eu.gpefrance.tenders.contract;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.Clock;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.collect.approch.ApprochProperties;

/** The names a failing directory did not give are asked again, without reading the contracts again. */
@SpringBootTest(properties = "decp.enabled=false")
@Import(TestcontainersConfiguration.class)
class CompanyNamesTests {

	@Autowired
	private JdbcTemplate jdbc;

	private MockRestServiceServer directory;

	private CompanyNames names;

	@BeforeEach
	void prepare() {
		jdbc.execute("TRUNCATE public_contract, company_name");
		jdbc.update("""
				INSERT INTO public_contract (decp_id, buyer_siret, winner_id, object, notified_on, collected_at)
				VALUES ('1', '26630746100019', '41148365400025', 'Éclairage', '2026-12-14', now())""");
		RestClient.Builder builder = RestClient.builder();
		directory = MockRestServiceServer.bindTo(builder).ignoreExpectOrder(true).build();
		names = new CompanyNames(jdbc, builder, new ApprochProperties(null, "https://directory.test"), Clock.systemUTC());
	}

	@Test
	void asksAgainTheNamesTheDirectoryRefused() {
		directory.expect(ExpectedCount.times(2), requestTo(containsString("/search"))).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
		assertThat(names.fill()).isZero();
		assertThat(jdbc.queryForObject("SELECT count(*) FROM company_name", Integer.class)).isZero();

		directory.reset();
		answer("266307461", "Hôpital");
		answer("411483654", "Électricité Martin");
		assertThat(names.fill()).isEqualTo(2);
		assertThat(jdbc.queryForMap("SELECT buyer_name, winner_name FROM public_contract"))
			.containsEntry("buyer_name", "Hôpital")
			.containsEntry("winner_name", "Électricité Martin");

		// Nothing is missing any more: the directory is not asked.
		directory.reset();
		assertThat(names.fill()).isZero();
	}

	private void answer(String siren, String name) {
		directory.expect(requestTo(containsString("q=" + siren)))
			.andRespond(withSuccess("{\"results\": [{\"siren\": \"" + siren + "\", \"nom_complet\": \"" + name + "\"}]}",
					MediaType.APPLICATION_JSON));
	}

}
