package eu.gpefrance.tenders.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.BDDMockito.willDoNothing;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import eu.gpefrance.tenders.ClockConfiguration;
import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.document.TestFiles;
import eu.gpefrance.tenders.mail.MailFailedException;
import eu.gpefrance.tenders.mail.Mailer;

/** From the file dropped to the mail: the date read, then each reminder sent once. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class NotificationTests {

	private static Instant now = Instant.parse("2026-12-01T08:00:00Z");

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@Autowired
	private NotificationService service;

	@MockitoBean
	private Mailer mailer;

	@TestBean
	private Clock clock;

	static Clock clock() {
		return new Clock() {
			@Override
			public ZoneId getZone() {
				return ClockConfiguration.ZONE;
			}

			@Override
			public Clock withZone(ZoneId zone) {
				return this;
			}

			@Override
			public Instant instant() {
				return now;
			}
		};
	}

	@BeforeEach
	void prepare() {
		now = Instant.parse("2026-12-01T08:00:00Z");
		jdbc.execute("TRUNCATE notification_setting, notification_sent, company_file, company_document, "
				+ "company_certification, employee_credential, employee, equipment, alert, tender_eligibility, tender "
				+ "RESTART IDENTITY CASCADE");
		jdbc.execute("""
				INSERT INTO app_user (id, email, display_name, password_hash, role, enabled, created_at)
				VALUES (1, 'marie@gpe.test', 'Marie Durand', 'x', 'USER', true, now())
				ON CONFLICT DO NOTHING""");
		given(mailer.ready()).willReturn(true);
	}

	@Test
	void theDateIsReadInTheFileThenRemindedOnceAtEachStep() {
		send("POST", "/api/company/documents", "{\"category\": \"INSURANCE\", \"name\": \"Décennale\"}");
		assertThat(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
			.multipart("/api/company/documents/1/files")
			.file(new MockMultipartFile("file", "decennale.pdf", "application/pdf",
					TestFiles.pdf("Attestation valable du 01/01/2026 au 31/12/2026")))
			.with(csrf())
			.with(TestUsers.user()))).hasStatus(HttpStatus.CREATED);
		assertThat(mvc.get().uri("/api/company/documents").with(TestUsers.user())).bodyJson()
			.isLenientlyEqualTo("[{\"issuedOn\": \"2026-01-01\", \"expiresOn\": \"2026-12-31\", "
					+ "\"datesSource\": \"« valable du 01/01/2026 au 31/12/2026 »\"}]");

		service.sendAll();
		then(mailer).should(never()).send(any(), any(), any());

		assertThat(send("PUT", "/api/notifications/settings", "{\"expiryDays\": 30}"))
			.hasStatusOk();
		service.sendAll();
		then(mailer).should().send(eq("marie@gpe.test"), any(), contains("Décennale : expire le 31/12/2026 (dans 30 jours)"));

		clearInvocations(mailer);
		service.sendAll();
		now = Instant.parse("2026-12-10T08:00:00Z");
		service.sendAll();
		then(mailer).should(never()).send(any(), any(), any());

		now = Instant.parse("2027-01-02T08:00:00Z");
		service.sendAll();
		then(mailer).should().send(any(), any(), contains("Décennale : expiré depuis le 31/12/2026"));
	}

	@Test
	void theNewTendersOfTheSavedSearchesAreSentOnceEvenAfterAFailure() {
		jdbc.update("""
				INSERT INTO alert (id, user_id, name, keywords, active, created_at, updated_at)
				VALUES (1, 1, 'PV PACA', '{solaire}', true, now(), now())""");
		tender(1, "Ancien marché", "2026-11-30T10:00:00Z");
		send("PUT", "/api/notifications/settings",
				"{\"email\": \"equipe@gpe.test\", \"expiryDays\": null}");
		// 01/12/2026 is a Tuesday: sent on Wednesdays and Fridays.
		assertThat(send("PUT", "/api/alerts/1/mail", "{\"days\": [3, 5]}")).hasStatusOk();
		assertThat(send("PUT", "/api/alerts/1/mail", "{\"days\": [8]}")).hasStatus(HttpStatus.BAD_REQUEST);
		tender(2, "Centrale solaire", "2026-12-01T12:00:00Z");

		service.sendAll();
		then(mailer).should(never()).send(any(), any(), any());

		now = Instant.parse("2026-12-02T08:00:00Z");
		willThrow(new MailFailedException("Le serveur de mail ne répond pas")).given(mailer).send(any(), any(), any());
		service.sendAll();
		assertThat(mvc.get().uri("/api/notifications/settings").with(TestUsers.user())).bodyJson()
			.isLenientlyEqualTo("{\"lastError\": \"Le serveur de mail ne répond pas\", \"lastSentAt\": null}");

		clearInvocations(mailer);
		willDoNothing().given(mailer).send(any(), any(), any());
		service.sendAll();
		org.mockito.ArgumentCaptor<String> text = org.mockito.ArgumentCaptor.forClass(String.class);
		then(mailer).should().send(eq("equipe@gpe.test"), any(), text.capture());
		assertThat(text.getValue()).contains("Centrale solaire", "Veille : PV PACA", "/tenders/2")
			.doesNotContain("Ancien marché");

		clearInvocations(mailer);
		tender(3, "Ombrières solaires", "2026-12-02T12:00:00Z");
		now = Instant.parse("2026-12-03T08:00:00Z");
		service.sendAll();
		then(mailer).should(never()).send(any(), any(), any());

		// Friday the computer was off: sent on Saturday, only what is new.
		now = Instant.parse("2026-12-05T08:00:00Z");
		service.sendAll();
		then(mailer).should().send(any(), eq("Un nouvel appel d'offres pour vos veilles"), contains("Ombrières solaires"));

		clearInvocations(mailer);
		tender(4, "Toiture solaire", "2026-12-05T12:00:00Z");
		now = Instant.parse("2026-12-06T08:00:00Z");
		service.sendAll();
		then(mailer).should(never()).send(any(), any(), any());
	}

	@Test
	void aWrongAddressIsRefused() {
		assertThat(send("PUT", "/api/notifications/settings", "{\"email\": \"pas une adresse\"}"))
			.hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(mvc.get().uri("/api/notifications/settings")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	private void tender(long id, String title, String createdAt) {
		jdbc.update("""
				INSERT INTO tender (id, source, external_id, title, status, follow_up_status, created_at, updated_at)
				VALUES (?, 'BOAMP', ?, ?, 'ACTIVE', 'NEW', ?::timestamptz, ?::timestamptz)""", id, "T" + id, title, createdAt,
				createdAt);
		jdbc.update("""
				INSERT INTO tender_eligibility (tender_id, state, reason, alert_revision, matched_alert_ids, indeterminate_alert_ids,
				    evaluated_at) VALUES (?, 'ELIGIBLE', '', 0, '{1}', '{}', now())""", id);
	}

	private MvcTestResult send(String method, String uri, String body) {
		return mvc.method(org.springframework.http.HttpMethod.valueOf(method))
			.uri(uri)
			.with(csrf())
			.with(TestUsers.user())
			.contentType(MediaType.APPLICATION_JSON)
			.content(body)
			.exchange();
	}

}
