package eu.gpefrance.tenders.document;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;

/** A DCE deposited by mistake goes with its documents, analyses and files; never while it is read. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class DossierDeletionTests {

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private FileStorage storage;

	private long tenderId;

	@BeforeEach
	void cleanDatabase() {
		jdbc.execute("TRUNCATE document_page, document, dossier, tender RESTART IDENTITY CASCADE");
		tenderId = jdbc.queryForObject("""
				INSERT INTO tender (source, external_id, title, status, created_at, updated_at)
				VALUES ('BOAMP', '26-9', 'Éclairage gymnase', 'ACTIVE', now(), now()) RETURNING id""", Long.class);
	}

	@Test
	void deletesTheDceWithItsDocumentsAnalysesAndFiles() throws IOException {
		Path file = storage.resolve("tenders/" + tenderId + "/v1/files/RC.pdf");
		Files.createDirectories(file.getParent());
		Files.writeString(file, "x");
		long dossierId = dossier("DONE");
		long documentId = jdbc.queryForObject("""
				INSERT INTO document (dossier_id, file_name, storage_path, size_bytes, sha256, piece_type, state)
				VALUES (?, 'RC.pdf', ?, 1, 'x', 'RC', 'READ') RETURNING id""", Long.class, dossierId,
				"tenders/" + tenderId + "/v1/files/RC.pdf");
		jdbc.update("INSERT INTO document_page (document_id, page_number, text, method) VALUES (?, 1, 'Article 1', 'TEXT')",
				documentId);
		long analysisId = jdbc.queryForObject("""
				INSERT INTO analysis (dossier_id, tender_id, status, model, prompt_version, input_fingerprint, created_at)
				VALUES (?, ?, 'DONE', 'm', 'p', 'f', now()) RETURNING id""", Long.class, dossierId, tenderId);
		jdbc.update("INSERT INTO analysis_document (analysis_id, document_id) VALUES (?, ?)", analysisId, documentId);

		assertThat(delete(dossierId)).hasStatus(HttpStatus.NO_CONTENT);

		for (String table : new String[] { "dossier", "document", "document_page", "analysis", "analysis_document" }) {
			assertThat(jdbc.queryForObject("SELECT count(*) FROM " + table, Long.class)).as(table).isZero();
		}
		assertThat(storage.resolve("tenders/" + tenderId + "/v1")).doesNotExist();
	}

	@Test
	void keepsADceWhileItIsRead() {
		long dossierId = dossier("PROCESSING");

		assertThat(delete(dossierId)).hasStatus(HttpStatus.CONFLICT);
		assertThat(jdbc.queryForObject("SELECT count(*) FROM dossier", Long.class)).isEqualTo(1);
	}

	private long dossier(String status) {
		return jdbc.queryForObject("""
				INSERT INTO dossier (tender_id, version, status, uploaded_at) VALUES (?, 1, ?, now()) RETURNING id""",
				Long.class, tenderId, status);
	}

	private MvcTestResult delete(long dossierId) {
		return mvc.delete().uri("/api/dossiers/" + dossierId).with(TestUsers.user()).with(csrf()).exchange();
	}

}
