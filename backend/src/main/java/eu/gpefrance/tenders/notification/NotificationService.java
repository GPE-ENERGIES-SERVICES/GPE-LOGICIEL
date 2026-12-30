package eu.gpefrance.tenders.notification;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import eu.gpefrance.tenders.company.CompanyDirectory;
import eu.gpefrance.tenders.company.CompanyDirectory.Expiry;
import eu.gpefrance.tenders.mail.MailFailedException;
import eu.gpefrance.tenders.mail.MailProperties;
import eu.gpefrance.tenders.mail.Mailer;

/**
 * The reminders each user asked for by mail: what ends in the company, and
 * the new tenders of his saved searches, on the days chosen for each of them.
 * One mail a day at most for each,
 * only when there is something new; a mail that did not leave is tried again
 * at the next round, so a computer switched on late loses nothing.
 */
@Service
public class NotificationService {

	/**
	 * @param email where the mails go, null for the address of the account
	 * @param expiryDays days before the end of a document, null for no reminder
	 */
	public record Choices(String email, Integer expiryDays) {
	}

	/** @param ready whether a mailbox is configured to send */
	public record Settings(String email, String accountEmail, Integer expiryDays, Instant lastSentAt,
			String lastError, boolean ready) {
	}

	private record Subscriber(long userId, String to, Integer expiryDays, LocalDate expirySentOn) {
	}

	/** A line of a mail and what is remembered once it is sent. */
	private record Item(String key, String line) {
	}

	private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private static final DateTimeFormatter MOMENT = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");

	/** The last reminder before the end. */
	private static final int LAST_DAYS = 7;

	/** Listed in one mail; the others are counted, with the link to the list. */
	private static final int MAX_TENDERS = 40;

	private final JdbcTemplate jdbc;

	private final CompanyDirectory company;

	private final Mailer mailer;

	private final MailProperties properties;

	private final Clock clock;

	public NotificationService(JdbcTemplate jdbc, CompanyDirectory company, Mailer mailer, MailProperties properties,
			Clock clock) {
		this.jdbc = jdbc;
		this.company = company;
		this.mailer = mailer;
		this.properties = properties;
		this.clock = clock;
	}

	public Settings settings(long userId) {
		return jdbc.queryForObject("""
				SELECT u.email AS account_email, s.* FROM app_user u LEFT JOIN notification_setting s ON s.user_id = u.id
				WHERE u.id = ?""", (row, n) -> new Settings(row.getString("email"), row.getString("account_email"),
				row.getObject("expiry_days", Integer.class), instant(row, "last_sent_at"), row.getString("last_error"), mailer.ready()), userId);
	}

	public Settings change(long userId, Choices choices) {
		String email = choices.email() == null || choices.email().isBlank() ? null : choices.email().strip();
		jdbc.update("""
				INSERT INTO notification_setting (user_id, email, expiry_days) VALUES (?, ?, ?)
				ON CONFLICT (user_id) DO UPDATE SET email = excluded.email, expiry_days = excluded.expiry_days,
				    last_error = NULL""", userId, email, choices.expiryDays());
		return settings(userId);
	}

	/** A trial mail, to the address of the settings. */
	public void test(long userId) {
		Settings settings = settings(userId);
		mailer.send(settings.email() == null ? settings.accountEmail() : settings.email(), "Essai des rappels GPE",
				"Les rappels par mail fonctionnent.\n\nRéglages : " + link("/settings/notifications"));
		jdbc.update("UPDATE notification_setting SET last_error = NULL WHERE user_id = ?", userId);
	}

	@Scheduled(cron = "${notifications.cron:0 0/15 8-19 * * *}", zone = "Europe/Paris")
	public void sendAll() {
		if (!mailer.ready()) {
			return;
		}
		List<Subscriber> subscribers = jdbc.query("""
				SELECT u.id AS user_id, coalesce(s.email, u.email) AS recipient, s.expiry_days, s.expiry_sent_on
				FROM app_user u LEFT JOIN notification_setting s ON s.user_id = u.id
				WHERE u.enabled AND (s.expiry_days IS NOT NULL
				    OR EXISTS (SELECT 1 FROM alert a WHERE a.user_id = u.id AND a.active AND a.mail_days <> '{}'))""",
				(row, n) -> new Subscriber(row.getLong("user_id"), row.getString("recipient"),
						row.getObject("expiry_days", Integer.class), row.getObject("expiry_sent_on", LocalDate.class)));
		for (Subscriber subscriber : subscribers) {
			try {
				remindExpiries(subscriber);
				announceTenders(subscriber);
			}
			catch (MailFailedException ex) {
				jdbc.update("""
						INSERT INTO notification_setting (user_id, last_error) VALUES (?, ?)
						ON CONFLICT (user_id) DO UPDATE SET last_error = excluded.last_error""", subscriber.userId(),
						ex.getReason());
			}
			catch (RuntimeException ex) {
				log.error("Reminders of user {} not sent", subscriber.userId(), ex);
			}
		}
	}

	private void remindExpiries(Subscriber subscriber) {
		LocalDate today = today();
		if (subscriber.expiryDays() == null || today.equals(subscriber.expirySentOn())) {
			return;
		}
		List<Item> items = new ArrayList<>();
		for (Expiry expiry : company.expiries(subscriber.expiryDays())) {
			long left = ChronoUnit.DAYS.between(today, expiry.endsOn());
			String step = left < 0 ? "EXPIRED" : left <= LAST_DAYS ? "LAST" : "SOON";
			String when = left < 0 ? "expiré depuis le " + DAY.format(expiry.endsOn())
					: left == 0 ? "expire aujourd'hui"
							: "expire le " + DAY.format(expiry.endsOn()) + " (dans " + left + (left > 1 ? " jours)" : " jour)");
			String who = expiry.kind().equals("CREDENTIAL") && expiry.detail() != null ? " (" + expiry.detail() + ")" : "";
			items.add(new Item(String.join(":", expiry.kind(), expiry.id().toString(), expiry.endsOn().toString(), step),
					"- " + expiry.title() + who + " : " + when));
		}
		items = unsent(subscriber, items);
		if (items.isEmpty()) {
			return;
		}
		mailer.send(subscriber.to(), items.size() == 1 ? "Un document à renouveler" : items.size() + " documents à renouveler",
				"À renouveler dans l'entreprise :\n\n" + lines(items) + "\n\nVoir les documents : " + link("/company")
						+ footer());
		sent(subscriber, items);
		jdbc.update("UPDATE notification_setting SET expiry_sent_on = ? WHERE user_id = ?", today, subscriber.userId());
	}

	private void announceTenders(Subscriber subscriber) {
		LocalDate today = today();
		// Due today, or on a day the computer was off since the last round; a day with nothing new is tried until its end.
		List<Long> due = jdbc.queryForList("""
				SELECT a.id FROM alert a WHERE a.user_id = ? AND a.active AND a.mail_sent_on IS DISTINCT FROM ?
				  AND EXISTS (SELECT 1 FROM generate_series(least(a.mail_checked_on + 1, ?), ?, interval '1 day') AS day
				      WHERE extract(isodow FROM day)::integer = ANY (a.mail_days))""", Long.class, subscriber.userId(), today, today,
				today);
		if (due.isEmpty()) {
			checked(subscriber, today);
			return;
		}
		Long[] searches = due.toArray(Long[]::new);
		List<Item> items = unsent(subscriber, jdbc.query("""
				SELECT t.id, t.title, t.buyer, t.deadline, string_agg(a.name, ', ' ORDER BY a.name) AS searches
				FROM alert a JOIN tender_eligibility e ON a.id = ANY (e.matched_alert_ids)
				JOIN tender t ON t.id = e.tender_id
				WHERE a.id = ANY (CAST(? AS bigint[])) AND t.status = 'ACTIVE' AND t.merged_into_id IS NULL AND t.created_at > a.mail_since
				  AND t.procedure_type IS DISTINCT FROM 'PURCHASE_PROJECT'
				GROUP BY t.id ORDER BY t.deadline NULLS LAST, t.id""", (row, n) -> tender(row), (Object) searches));
		if (items.isEmpty()) {
			checked(subscriber, today);
			return;
		}
		int more = items.size() - MAX_TENDERS;
		mailer.send(subscriber.to(),
				items.size() == 1 ? "Un nouvel appel d'offres pour vos veilles"
						: items.size() + " nouveaux appels d'offres pour vos veilles",
				lines(items.subList(0, Math.min(items.size(), MAX_TENDERS)))
						+ (more > 0 ? "\n\nEt " + more + " de plus." : "") + "\n\nToutes vos veilles : " + link("/alerts")
						+ footer());
		sent(subscriber, items);
		jdbc.update("UPDATE alert SET mail_sent_on = ? WHERE id = ANY (CAST(? AS bigint[]))", today, searches);
		checked(subscriber, today);
	}

	private void checked(Subscriber subscriber, LocalDate today) {
		jdbc.update("UPDATE alert SET mail_checked_on = ? WHERE user_id = ? AND mail_checked_on < ?", today,
				subscriber.userId(), today);
	}

	private Item tender(ResultSet row) throws SQLException {
		Timestamp deadline = row.getTimestamp("deadline");
		String buyer = row.getString("buyer");
		return new Item("TENDER:" + row.getLong("id"), "- " + row.getString("title") + (buyer == null ? "" : "\n  " + buyer)
				+ (deadline == null ? "" : "\n  À rendre le " + MOMENT.format(deadline.toInstant().atZone(zone())))
				+ "\n  Veille : " + row.getString("searches") + "\n  " + link("/tenders/" + row.getLong("id")));
	}

	private List<Item> unsent(Subscriber subscriber, List<Item> items) {
		List<String> known = jdbc.queryForList("SELECT item FROM notification_sent WHERE user_id = ?", String.class,
				subscriber.userId());
		return items.stream().filter(item -> !known.contains(item.key())).toList();
	}

	/** Remembered only once the mail left. */
	private void sent(Subscriber subscriber, List<Item> items) {
		Timestamp now = Timestamp.from(clock.instant());
		jdbc.batchUpdate("INSERT INTO notification_sent (user_id, item, sent_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
				items, 100, (statement, item) -> {
					statement.setLong(1, subscriber.userId());
					statement.setString(2, item.key());
					statement.setTimestamp(3, now);
				});
		jdbc.update("""
				INSERT INTO notification_setting (user_id, last_sent_at) VALUES (?, ?)
				ON CONFLICT (user_id) DO UPDATE SET last_sent_at = excluded.last_sent_at, last_error = NULL""",
				subscriber.userId(), now);
		log.info("{} reminders sent to user {}", items.size(), subscriber.userId());
	}

	private static String lines(List<Item> items) {
		return String.join("\n", items.stream().map(Item::line).toList());
	}

	private String footer() {
		return "\n\nChanger ou arrêter ces mails : " + link("/settings/notifications");
	}

	private String link(String path) {
		return properties.link(path);
	}

	private LocalDate today() {
		return LocalDate.now(clock);
	}

	private ZoneId zone() {
		return clock.getZone();
	}

	private static Instant instant(ResultSet row, String column) throws SQLException {
		Timestamp moment = row.getTimestamp(column);
		return moment == null ? null : moment.toInstant();
	}

}
