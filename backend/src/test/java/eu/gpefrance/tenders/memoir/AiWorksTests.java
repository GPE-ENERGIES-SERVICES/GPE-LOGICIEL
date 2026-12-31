package eu.gpefrance.tenders.memoir;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.analysis.ExtractionClient;
import eu.gpefrance.tenders.analysis.ExtractionClient.ModelAnswer;
import eu.gpefrance.tenders.analysis.FailureKind;
import eu.gpefrance.tenders.analysis.ProviderException;

/** The works of the AI followed on every page, and taken up where a cut stopped them. */
@SpringBootTest(properties = { "analysis.enabled=true", "analysis.provider=test",
		"analysis.external-transmission-allowed=true", "memoir.async=false" })
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AiWorksTests {

	private static final ModelAnswer SECTION = new ModelAnswer("{\"html\": \"<p>Texte</p>\", \"missing\": []}", 10, 10);

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@MockitoBean
	private ExtractionClient client;

	private long tenderId;

	@BeforeEach
	void prepare() {
		jdbc.execute("TRUNCATE ai_call, analysis, memoir, tender RESTART IDENTITY CASCADE");
		tenderId = jdbc.queryForObject("""
				INSERT INTO tender (source, external_id, title, status, created_at, updated_at)
				VALUES ('BOAMP', '26-1', 'Éclairage', 'ACTIVE', now(), now()) RETURNING id""", Long.class);
		given(client.provider()).willReturn("test");
		given(client.model()).willReturn("test-model");
	}

	private MvcTestResult post(String path) {
		return mvc.post().uri(path).with(TestUsers.user()).with(csrf()).exchange();
	}

	private MvcTestResult works() {
		return mvc.get().uri("/api/ai-works").with(TestUsers.user()).exchange();
	}

	@Test
	void writesOnlyTheMissingSectionsAfterACut() {
		jdbc.update("""
				INSERT INTO memoir (title, tender_id, status, outline_validated_at, created_by, created_at, updated_at)
				VALUES ('Mémoire', ?, 'DRAFT', now(), 'Marie Durand', now(), now())""", tenderId);
		for (int i = 1; i <= 4; i++) {
			jdbc.update("""
					INSERT INTO memoir_section (memoir_id, position, title, updated_at) VALUES (1, ?, ?, now())""", i, "Partie " + i);
		}
		given(client.complete(any())).willReturn(SECTION)
			.willThrow(new ProviderException(FailureKind.TEMPORARY, "network"))
			.willReturn(SECTION);

		// Three of the four parts are asked for; the network is cut during the second.
		assertThat(mvc.post().uri("/api/memoirs/1/writing").with(TestUsers.user()).with(csrf())
			.contentType("application/json").content("{\"sectionIds\": [1, 2, 3]}")).hasStatus(HttpStatus.ACCEPTED);
		assertThat(written()).containsExactly(1L);
		assertThat(works()).hasStatusOk().bodyJson().isLenientlyEqualTo("""
				[{"id": "memoir-1", "kind": "MEMOIR_SECTION", "state": "FAILED", "title": "Mémoire", "page": "/memoirs/1",
				  "done": 1, "total": 3, "resumePath": "/api/memoirs/1/job/resumption"}]""");

		assertThat(post("/api/memoirs/1/job/resumption")).hasStatus(HttpStatus.ACCEPTED);
		// The first part is not paid again, and the one never asked for stays empty.
		assertThat(written()).containsExactly(1L, 2L, 3L);
		verify(client, times(4)).complete(any());
		assertThat(works()).bodyJson().isLenientlyEqualTo("[{\"id\": \"memoir-2\", \"state\": \"DONE\", \"total\": 2}]");
		assertThat(post("/api/memoirs/1/job/resumption")).hasStatus(HttpStatus.CONFLICT);
	}

	private List<Long> written() {
		return jdbc.queryForList("SELECT id FROM memoir_section WHERE content IS NOT NULL ORDER BY id", Long.class);
	}

	@Test
	void followsTheAnalysesAndTheCallsOfThePersonOnly() {
		jdbc.update("""
				INSERT INTO dossier (tender_id, version, status, auto_analysis, uploaded_by, uploaded_at)
				VALUES (?, 1, 'DONE', true, 'Marie Durand', now())""", tenderId);
		for (String status : List.of("FAILED", "RETRY_WAITING")) {
			jdbc.update("""
					INSERT INTO analysis (tender_id, dossier_id, kind, status, provider, model, prompt_version,
					    input_fingerprint, created_at, finished_at)
					VALUES (?, 1, 'DCE_SUMMARY', ?, 'test', 'm', 'v', 'f', now(), now())""", tenderId, status);
		}
		call("Marie Durand", "ESTIMATE_DRAFT", "/estimates/4", "INTERRUPTED");
		call("Marie Durand", "ESTIMATE_REVIEW", "/estimates/4", "RUNNING");
		call("Autre Personne", "ESTIMATE_REVIEW", "/estimates/5", "RUNNING");

		// The analysis that replaced the failed one, though started by itself from her file.
		assertThat(works()).hasStatusOk().bodyJson().isLenientlyEqualTo("""
				[{"id": "analysis-2", "state": "WAITING", "resumePath": "/api/analyses/2/send-now"},
				 {"id": "call-1", "state": "FAILED", "page": "/estimates/4", "resumePath": "/api/x"},
				 {"id": "call-2", "state": "RUNNING", "resumePath": null}]""");
		assertThat(works()).bodyJson().extractingPath("$.length()").isEqualTo(3);
		assertThat(mvc.get().uri("/api/ai-works")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void showsTheReadingOfAFileThenItsAnalysis() {
		jdbc.update("""
				INSERT INTO dossier (tender_id, version, status, auto_analysis, uploaded_by, uploaded_at)
				VALUES (?, 1, 'PROCESSING', true, 'Marie Durand', now())""", tenderId);
		assertThat(works()).hasStatusOk().bodyJson().isLenientlyEqualTo("""
				[{"id": "reading-1", "kind": "DCE_READING", "state": "RUNNING", "done": 0, "total": 0}]""");

		// Just read: its analysis may still be queued, nothing is said to be over.
		jdbc.update("UPDATE dossier SET status = 'DONE', processed_at = now()");
		assertThat(works()).bodyJson().extractingPath("$[0].state").isEqualTo("RUNNING");
		jdbc.update("UPDATE dossier SET processed_at = now() - interval '1 minute'");
		assertThat(works()).bodyJson().extractingPath("$[0].state").isEqualTo("DONE");

		jdbc.update("""
				INSERT INTO analysis (tender_id, dossier_id, kind, status, provider, model, prompt_version,
				    input_fingerprint, created_at, next_attempt_at)
				VALUES (?, 1, 'DCE_SUMMARY', 'PENDING', 'test', 'm', 'v', 'f', now(), now() + interval '2 minutes')""", tenderId);
		assertThat(works()).bodyJson().extractingPath("$.length()").isEqualTo(1);
		assertThat(works()).bodyJson().extractingPath("$[0].message").isEqualTo("Elle part toute seule dans moins de deux minutes.");
	}

	private void call(String user, String kind, String page, String status) {
		jdbc.update("""
				INSERT INTO ai_call (kind, model, input_tokens, output_tokens, created_by, created_at, tender_id, status, page,
				    request_path, resumable) VALUES (?, 'm', 0, 0, ?, now(), ?, ?, ?, '/api/x', true)""", kind, user, tenderId,
				status, page);
	}

	@Test
	void neverPaysTheSameRequestTwiceAtOnce() {
		jdbc.update("INSERT INTO estimate (tender_id, version, status, vat_rate, created_by, created_at, updated_at) "
				+ "VALUES (?, 1, 'DRAFT', 0.2, 'Marie Durand', now(), now())", tenderId);
		jdbc.update("INSERT INTO estimate_item (estimate_id, position, designation, price_mode) VALUES (1, 1, 'Coffret', 'COMPOSED')");
		given(client.complete(any())).willReturn(new ModelAnswer("{\"points\": []}", 10, 10));

		assertThat(mvc.post().uri("/api/estimates/1/review").header("X-Page", "/estimates/1").with(TestUsers.admin())
			.with(csrf())).hasStatusOk();
		assertThat(jdbc.queryForMap("SELECT page, request_path, resumable FROM ai_call"))
			.containsEntry("page", "/estimates/1")
			.containsEntry("request_path", "/api/estimates/1/review")
			.containsEntry("resumable", true);

		jdbc.update("UPDATE ai_call SET status = 'RUNNING'");
		assertThat(mvc.post().uri("/api/estimates/1/review").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.CONFLICT);
		verify(client, times(1)).complete(any());
	}

}
