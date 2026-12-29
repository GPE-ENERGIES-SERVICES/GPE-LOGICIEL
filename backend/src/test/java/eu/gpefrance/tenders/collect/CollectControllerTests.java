package eu.gpefrance.tenders.collect;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import eu.gpefrance.tenders.SecurityConfiguration;
import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.user.AppUserDetailsService;

@WebMvcTest(CollectController.class)
@Import(SecurityConfiguration.class)
class CollectControllerTests {

	@Autowired
	private MockMvcTester mvc;

	@MockitoBean
	private AppUserDetailsService userDetailsService;

	@MockitoBean
	private CollectService collectService;

	@MockitoBean
	private CollectRunRepository runs;

	@MockitoBean
	private CollectCatchUp catchUp;

	@Test
	void returnsTheJournalWithTheRunningFlag() {
		CollectRun run = new CollectRun("BOAMP", CollectTrigger.SCHEDULED, LocalDate.of(2026, 10, 5),
				Instant.parse("2026-10-05T05:00:00Z"));
		run.fail(12, 3, "IllegalStateException: API down", Instant.parse("2026-10-05T05:02:00Z"));
		given(runs.findAllByOrderByStartedAtDesc(any(Pageable.class))).willReturn(List.of(run));
		given(collectService.isRunning()).willReturn(true);

		assertThat(mvc.get().uri("/api/collect-runs").with(TestUsers.user()))
			.hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					{"running": true, "runs": [{"status": "FAILED", "trigger": "SCHEDULED",
					"sinceDate": "2026-10-05", "noticesReceived": 12, "noticesNew": 3,
					"errorMessage": "IllegalStateException: API down"}]}
					""");
	}

	@Test
	void returnsTheReportOfEachRun() {
		CollectRun run = new CollectRun("TED", CollectTrigger.SCHEDULED, LocalDate.of(2026, 10, 5),
				Instant.parse("2026-10-05T05:00:00Z"));
		run.succeed(10, 6, Instant.parse("2026-10-05T05:01:00Z"));
		run.report(1, new NormalizationReport(4, 1, 1, 0), Instant.parse("2026-10-05T05:02:00Z"));
		given(runs.findAllByOrderByStartedAtDesc(any(Pageable.class))).willReturn(List.of(run));

		assertThat(mvc.get().uri("/api/collect-runs").with(TestUsers.user()))
			.hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					{"runs": [{"source": "TED", "noticesReceived": 10, "noticesNew": 6, "noticesKnown": 3,
					"noticesRejected": 1, "tendersCreated": 4, "tendersUpdated": 1, "noticesIgnored": 1,
					"noticeErrors": 0, "finishedAt": "2026-10-05T05:02:00Z"}]}
					""");
	}

	@Test
	void returnsTheStateOfEachSource() {
		CollectRun success = new CollectRun("BOAMP", CollectTrigger.SCHEDULED, LocalDate.of(2026, 10, 4),
				Instant.parse("2026-10-04T05:00:00Z"));
		success.succeed(5, 5, Instant.parse("2026-10-04T05:01:00Z"));
		CollectRun failure = new CollectRun("BOAMP", CollectTrigger.SCHEDULED, LocalDate.of(2026, 10, 5),
				Instant.parse("2026-10-05T05:00:00Z"));
		failure.fail(0, 0, "timeout", Instant.parse("2026-10-05T05:00:30Z"));
		given(collectService.sources()).willReturn(List.of(
				new CollectService.SourceState("BOAMP", SourceAccess.AUTOMATED, true, false, failure, success),
				new CollectService.SourceState("PLACE", SourceAccess.NOT_AUTOMATABLE, false, false, null, null)));

		assertThat(mvc.get().uri("/api/collect-runs/sources").with(TestUsers.user()))
			.hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					[{"source": "BOAMP", "access": "AUTOMATED", "active": true, "running": false,
					  "lastRun": {"status": "FAILED", "errorMessage": "timeout"},
					  "lastSuccess": {"status": "SUCCESS", "startedAt": "2026-10-04T05:00:00Z"}},
					 {"source": "PLACE", "access": "NOT_AUTOMATABLE", "active": false, "lastRun": null,
					  "lastSuccess": null}]
					""");
	}

	@Test
	void returnsThePeriodCoveredTheNextRunAndTheAlertOfASource() {
		CollectRun success = new CollectRun("BOAMP", CollectTrigger.CATCH_UP, LocalDate.of(2026, 10, 11),
				LocalDate.of(2026, 10, 22), Instant.parse("2026-10-22T05:00:00Z"));
		success.succeed(5, 5, Instant.parse("2026-10-22T05:01:00Z"));
		CollectRun failure = new CollectRun("BOAMP", CollectTrigger.SCHEDULED, LocalDate.of(2026, 10, 21),
				LocalDate.of(2026, 10, 23), Instant.parse("2026-10-23T05:00:00Z"));
		failure.fail(0, 0, "HttpServerErrorException: 503", Instant.parse("2026-10-23T05:00:30Z"));
		given(collectService.sources()).willReturn(List.of(new CollectService.SourceState("BOAMP",
				SourceAccess.AUTOMATED, true, false, failure, success, failure, Instant.parse("2026-10-23T11:00:00Z"),
				30L, true, true)));
		given(catchUp.isRunning()).willReturn(true);

		assertThat(mvc.get().uri("/api/collect-runs/sources").with(TestUsers.user()))
			.hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					[{"source": "BOAMP", "overdue": true, "workingHoursSinceSuccess": 30, "catchingUp": true,
					  "nextRun": "2026-10-23T11:00:00Z",
					  "lastSuccess": {"trigger": "CATCH_UP", "sinceDate": "2026-10-11", "untilDate": "2026-10-22"},
					  "lastFailure": {"status": "FAILED", "errorMessage": "HttpServerErrorException: 503"}}]
					""");
	}

	@Test
	void requiresAnAuthenticatedUser() {
		assertThat(mvc.get().uri("/api/collect-runs")).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void letsAnAdministratorStartAManualCollection() {
		assertThat(mvc.post().uri("/api/collect-runs").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.ACCEPTED);

		verify(collectService).startInBackground(null, CollectTrigger.MANUAL, null);
	}

	@Test
	void startsAnInitialLoadFromTheGivenDay() {
		assertThat(mvc.post().uri("/api/collect-runs?since=2026-09-01").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.ACCEPTED);

		verify(collectService).startInBackground(null, CollectTrigger.MANUAL, LocalDate.of(2026, 9, 1));
	}

	@Test
	void startsTheCollectionOfOneSource() {
		assertThat(mvc.post()
			.uri("/api/collect-runs?source=BOAMP&since=2026-09-01")
			.with(TestUsers.admin())
			.with(csrf())).hasStatus(HttpStatus.ACCEPTED);

		verify(collectService).startInBackground("BOAMP", CollectTrigger.MANUAL, LocalDate.of(2026, 9, 1));
	}

	@Test
	void refusesASourceThatIsNotCollected() {
		willThrow(CollectSourceException.notCollected("PROTECTED")).given(collectService)
			.startInBackground("PROTECTED", CollectTrigger.MANUAL, null);

		assertThat(mvc.post().uri("/api/collect-runs?source=PROTECTED").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.BAD_REQUEST)
			.bodyJson()
			.extractingPath("$.detail")
			.isEqualTo("La source PROTECTED n'est pas collectée automatiquement");
	}

	@Test
	void refusesAPeriodOutOfRange() {
		willThrow(new CollectPeriodException(LocalDate.of(2025, 10, 4))).given(collectService)
			.startInBackground(null, CollectTrigger.MANUAL, LocalDate.of(2020, 1, 1));

		assertThat(mvc.post().uri("/api/collect-runs?since=2020-01-01").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.BAD_REQUEST)
			.bodyJson()
			.extractingPath("$.detail")
			.isEqualTo("La collecte peut commencer au plus tôt le 04/10/2025 et au plus tard aujourd'hui");
	}

	@Test
	void refusesAManualCollectionToAUser() {
		assertThat(mvc.post().uri("/api/collect-runs").with(TestUsers.user()).with(csrf()))
			.hasStatus(HttpStatus.FORBIDDEN);

		verifyNoInteractions(collectService);
	}

	@Test
	void refusesARequestWithoutCsrfToken() {
		assertThat(mvc.post().uri("/api/collect-runs").with(TestUsers.admin())).hasStatus(HttpStatus.FORBIDDEN);
	}

	@Test
	void refusesASecondCollectionWhileOneIsRunning() {
		willThrow(new CollectAlreadyRunningException()).given(collectService)
			.startInBackground(null, CollectTrigger.MANUAL, null);

		assertThat(mvc.post().uri("/api/collect-runs").with(TestUsers.admin()).with(csrf()))
			.hasStatus(HttpStatus.CONFLICT)
			.bodyJson()
			.extractingPath("$.detail")
			.isEqualTo("Une collecte est déjà en cours");
	}

}
