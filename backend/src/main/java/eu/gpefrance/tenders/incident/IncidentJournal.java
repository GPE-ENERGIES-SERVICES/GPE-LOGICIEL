package eu.gpefrance.tenders.incident;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.stream.Collectors;

import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxy;
import ch.qos.logback.core.AppenderBase;
import eu.gpefrance.tenders.mail.MailFailedException;
import eu.gpefrance.tenders.mail.MailProperties;
import eu.gpefrance.tenders.mail.Mailer;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;

/**
 * What broke in the software, for its administrators: every error the server
 * logs, whatever the feature, and the pages that crashed in a browser. The
 * same failure is counted until someone marks it as dealt with, and told by
 * mail once when a mailbox is configured.
 */
@Service
public class IncidentJournal {

	/**
	 * @param page address of the page that crashed, null for the server
	 * @param userName who had it, null for the server
	 */
	public record Incident(long id, String area, String page, String userName, String detail, int occurrences,
			Instant firstAt, Instant lastAt) {
	}

	private record Failure(String fingerprint, String area, String page, String userName, String detail, Instant at) {
	}

	private static final org.slf4j.Logger log = LoggerFactory.getLogger(IncidentJournal.class);

	private static final String OURS = "eu.gpefrance.tenders.";

	/** The collect catches up by itself and has its own page. */
	private static final String COLLECT = OURS + "collect.";

	/** The parts of the software as its users name them, by package. */
	private static final Map<String, String> AREAS = Map.ofEntries(Map.entry("analysis", "Analyse par l'IA"),
			Map.entry("alert", "Veilles"), Map.entry("company", "Entreprise"), Map.entry("contract", "Marchés attribués"),
			Map.entry("document", "Lecture des DCE"), Map.entry("duplicate", "Doublons"),
			Map.entry("eligibility", "Tri des appels d'offres"), Map.entry("equipment", "Fiches techniques"),
			Map.entry("estimate", "Chiffrage"), Map.entry("mail", "Mails"), Map.entry("memoir", "Mémoire technique"),
			Map.entry("notification", "Rappels par mail"), Map.entry("response", "Dossier de réponse"),
			Map.entry("supplier", "Tarifs fournisseurs"), Map.entry("tender", "Appels d'offres"),
			Map.entry("user", "Comptes et connexion"));

	private static final int MAX_DETAIL = 4000;

	private static final Duration KEPT = Duration.ofDays(90);

	/** Written apart from what failed; full, the next ones are left out rather than slowing the software down. */
	private final BlockingQueue<Failure> waiting = new ArrayBlockingQueue<>(100);

	private final AppenderBase<ILoggingEvent> appender = new AppenderBase<>() {
		@Override
		protected void append(ILoggingEvent event) {
			if (event.getLevel().isGreaterOrEqual(Level.ERROR) && followed(event.getLoggerName())) {
				logged(event);
			}
		}
	};

	private final JdbcTemplate jdbc;

	private final Mailer mailer;

	private final MailProperties mail;

	private final Clock clock;

	public IncidentJournal(JdbcTemplate jdbc, Mailer mailer, MailProperties mail, Clock clock) {
		this.jdbc = jdbc;
		this.mailer = mailer;
		this.mail = mail;
		this.clock = clock;
	}

	@PostConstruct
	void listen() {
		appender.setContext((LoggerContext) LoggerFactory.getILoggerFactory());
		appender.start();
		root().addAppender(appender);
	}

	@PreDestroy
	void stop() {
		root().detachAppender(appender);
		appender.stop();
	}

	private static Logger root() {
		return (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
	}

	/** Our own errors and the requests that failed; not what a library logs and we handle (a duplicate refused…). */
	private static boolean followed(String logger) {
		return logger.startsWith(OURS) && !logger.startsWith(COLLECT) || logger.startsWith("org.apache.catalina.core")
				|| logger.startsWith("org.springframework.scheduling") || logger.startsWith("org.springframework.aop");
	}

	private void logged(ILoggingEvent event) {
		Throwable cause = event.getThrowableProxy() instanceof ThrowableProxy proxy ? proxy.getThrowable() : null;
		while (cause != null && cause.getCause() != null && cause.getCause() != cause) {
			cause = cause.getCause();
		}
		// The person left the page while it was answered.
		if (cause != null && cause.getClass().getSimpleName().matches("ClientAbort.*|AsyncRequestNotUsable.*")) {
			return;
		}
		String place = cause == null ? event.getLoggerName()
				: Arrays.stream(cause.getStackTrace())
					.filter(frame -> frame.getClassName().startsWith(OURS))
					.findFirst()
					.map(StackTraceElement::toString)
					.orElse(event.getLoggerName());
		String owner = event.getLoggerName().startsWith(OURS) ? event.getLoggerName() : place;
		String detail = event.getFormattedMessage() + (cause == null ? "" : "\n" + cause + "\n" + Arrays
			.stream(cause.getStackTrace()).limit(12).map(frame -> "  " + frame).collect(Collectors.joining("\n")));
		waiting.offer(new Failure(cut((cause == null ? event.getMessage() : cause.getClass().getName()) + "|" + place, 500),
				area(owner), null, null, cut(detail, MAX_DETAIL), clock.instant()));
	}

	private static String area(String name) {
		String part = name.startsWith(OURS) ? name.substring(OURS.length()).replaceAll("\\..*", "") : "";
		return AREAS.getOrDefault(part, "Logiciel");
	}

	/** A page that crashed in the browser of someone; the same page of another tender is the same failure. */
	public void crashed(String page, String detail, String userName) {
		waiting.offer(new Failure(cut("PAGE|" + page.replaceAll("\\d+", "n") + "|" + detail.lines().findFirst().orElse(""), 500),
				"Affichage d'une page", cut(page, 300), userName, cut(detail, MAX_DETAIL), clock.instant()));
	}

	public List<Incident> open() {
		return jdbc.query("SELECT * FROM incident WHERE resolved_at IS NULL ORDER BY last_at DESC, id DESC LIMIT 500",
				(row, n) -> new Incident(row.getLong("id"), row.getString("area"), row.getString("page"),
						row.getString("user_name"), row.getString("detail"), row.getInt("occurrences"),
						row.getTimestamp("first_at").toInstant(), row.getTimestamp("last_at").toInstant()));
	}

	/** Dealt with: it comes back, and is told again, if it happens again. */
	public void resolve(long id, String userName) {
		jdbc.update("UPDATE incident SET resolved_at = ?, resolved_by = ? WHERE id = ? AND resolved_at IS NULL", now(),
				userName, id);
	}

	@Scheduled(fixedDelay = 10_000)
	void write() {
		Failure failure;
		while ((failure = waiting.poll()) != null) {
			try {
				Timestamp at = Timestamp.from(failure.at());
				jdbc.update("""
						INSERT INTO incident (fingerprint, area, page, user_name, detail, first_at, last_at)
						VALUES (?, ?, ?, ?, ?, ?, ?)
						ON CONFLICT (fingerprint) WHERE resolved_at IS NULL DO UPDATE SET
						    occurrences = incident.occurrences + 1, last_at = excluded.last_at, page = excluded.page,
						    user_name = excluded.user_name, detail = excluded.detail""", failure.fingerprint(),
						failure.area(), failure.page(), failure.userName(), failure.detail(), at, at);
			}
			catch (RuntimeException ex) {
				// Never as an error: it would be taken for a new failure, endlessly.
				log.warn("Failure not kept: {}", ex.toString());
				return;
			}
		}
	}

	/** One mail for all that is new, without the technical detail, which stays in the software. */
	@Scheduled(fixedDelay = 900_000, initialDelay = 60_000)
	void tell() {
		try {
			jdbc.update("DELETE FROM incident WHERE last_at < ?", Timestamp.from(clock.instant().minus(KEPT)));
			if (!mailer.ready()) {
				return;
			}
			List<Map<String, Object>> fresh = jdbc
				.queryForList("SELECT id, area FROM incident WHERE resolved_at IS NULL AND mailed_at IS NULL ORDER BY id");
			List<String> admins = jdbc.queryForList("SELECT email FROM app_user WHERE enabled AND role = 'ADMIN'", String.class);
			if (fresh.isEmpty() || admins.isEmpty()) {
				return;
			}
			String areas = fresh.stream().map(row -> "- " + row.get("area")).distinct().collect(Collectors.joining("\n"));
			for (String admin : admins) {
				mailer.send(admin, "Un problème est survenu dans le logiciel",
						"À regarder :\n\n" + areas + "\n\nVoir le détail : " + mail.link("/settings/supervision/incidents"));
			}
			jdbc.batchUpdate("UPDATE incident SET mailed_at = ? WHERE id = ?", fresh, 100, (statement, row) -> {
				statement.setTimestamp(1, now());
				statement.setLong(2, (Long) row.get("id"));
			});
		}
		catch (MailFailedException ex) {
			log.warn("Failures not told by mail, tried again later: {}", ex.getReason());
		}
		catch (RuntimeException ex) {
			log.warn("Failures not told: {}", ex.toString());
		}
	}

	private Timestamp now() {
		return Timestamp.from(clock.instant());
	}

	/** Text PostgreSQL takes: no null character. */
	private static String cut(String text, int length) {
		String clean = text.replace("\0", "");
		return clean.length() <= length ? clean : clean.substring(0, length);
	}

}
