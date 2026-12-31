package eu.gpefrance.tenders.incident;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.times;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.mail.MailFailedException;
import eu.gpefrance.tenders.mail.Mailer;

/** What breaks reaches an administrator, once, until it is dealt with. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class IncidentTests {

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private IncidentJournal journal;

	@MockitoBean
	private Mailer mailer;

	@BeforeEach
	void prepare() {
		journal.write();
		jdbc.execute("TRUNCATE incident, app_user RESTART IDENTITY CASCADE");
		jdbc.update("""
				INSERT INTO app_user (email, display_name, password_hash, role, enabled, created_at)
				VALUES ('admin@gpe.test', 'Admin', 'x', 'ADMIN', true, now()), ('marie@gpe.test', 'Marie', 'x', 'USER', true, now())""");
	}

	@Test
	void countsTheErrorsOfTheServerAndLeavesOutTheCollect() {
		for (int i = 0; i < 2; i++) {
			LoggerFactory.getLogger("eu.gpefrance.tenders.document.DocumentProcessor")
				.error("Dossier {} could not be processed", i, new IllegalStateException("fichier illisible"));
		}
		LoggerFactory.getLogger("eu.gpefrance.tenders.collect.CollectService").error("TED collection failed");
		LoggerFactory.getLogger("org.hibernate.engine.jdbc.spi.SqlExceptionHelper").error("duplicate key");
		LoggerFactory.getLogger("eu.gpefrance.tenders.document.DocumentProcessor").warn("only a warning");
		journal.write();

		assertThat(mvc.get().uri("/api/incidents").with(TestUsers.admin())).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("[{\"area\": \"Lecture des DCE\", \"occurrences\": 2, \"page\": null}]");
		assertThat(journal.open()).hasSize(1);
		assertThat(journal.open().getFirst().detail()).contains("Dossier 1", "fichier illisible");
	}

	@Test
	void aPageThatCrashedIsKeptUntilDealtWith() {
		report("/tenders/12");
		report("/tenders/13");
		assertThat(mvc.get().uri("/api/incidents").with(TestUsers.user())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(mvc.get().uri("/api/incidents").with(TestUsers.admin())).bodyJson()
			.isLenientlyEqualTo("[{\"id\": 1, \"page\": \"/tenders/13\", \"userName\": \"Marie Durand\", \"occurrences\": 2}]");

		assertThat(mvc.post().uri("/api/incidents/1/resolve").with(csrf()).with(TestUsers.user())).hasStatus(HttpStatus.FORBIDDEN);
		assertThat(mvc.post().uri("/api/incidents/1/resolve").with(csrf()).with(TestUsers.admin()))
			.hasStatus(HttpStatus.NO_CONTENT);
		assertThat(journal.open()).isEmpty();

		report("/tenders/12");
		assertThat(journal.open()).hasSize(1);
	}

	@Test
	void tellsTheAdministratorsOnce() {
		report("/tenders/12");
		given(mailer.ready()).willReturn(true);
		willThrow(new MailFailedException("Le serveur de mail ne répond pas.")).given(mailer).send(any(), any(), any());
		journal.tell();
		willDoNothing().given(mailer).send(any(), any(), any());
		journal.tell();
		journal.tell();

		// Tried again after the failure, then no more; never to someone who is not an administrator.
		then(mailer).should(times(2)).send(eq("admin@gpe.test"), any(), contains("/settings/supervision/incidents"));
		then(mailer).should(times(2)).send(any(), any(), any());
	}

	private void report(String page) {
		assertThat(mvc.post().uri("/api/incidents").with(csrf()).with(TestUsers.user())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"page\": \"" + page + "\", \"detail\": \"TypeError: x is undefined\"}")).hasStatus(HttpStatus.NO_CONTENT);
		journal.write();
	}

}
