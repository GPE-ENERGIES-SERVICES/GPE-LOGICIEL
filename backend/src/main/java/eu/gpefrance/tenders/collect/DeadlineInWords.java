package eu.gpefrance.tenders.collect;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import eu.gpefrance.tenders.ClockConfiguration;

/**
 * The new deadline of the offers when a rectification only says it in words:
 * « Au lieu de 15/12/2026 à 12h00, lire 12/01/2027 à 12h00 », « la date limite
 * de remise des offres est reportée au 9 décembre 2026 à 12h00 ».
 */
public final class DeadlineInWords {

	private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;

	/** What is due: offers, applications. */
	private static final String DUE = "(?:offres?|plis|propositions|candidatures?|demandes de participation)";

	/** The deadline of the offers is spoken of. */
	private static final Pattern SUBJECT = Pattern.compile(
			"(?:dates?|heures?|d[ée]lais?|limites?|report)\\b[^.;]{0,60}?(?:remises?|r[ée]ceptions?|d[ée]p[ôo]ts?)\\b(?:[^\\n.;]{0,30}?"
					+ DUE + "|\\s*:)" + "|\\bremise des " + DUE + "\\s*:" + "|" + DUE
					+ "[^\\n.;]{0,30}?remises? au plus tard" + "|date (?:de )?limite (?:de l'|des )?" + DUE,
			FLAGS);

	/** Another subject starts: its dates are not the deadline. */
	private static final Pattern OTHER_SUBJECT = Pattern.compile(
			"ouverture|questions?\\b|visites?\\b|dur[ée]e|d[ée]but|d[ée]marrage|validit[ée]|renseignements|notification|ex[ée]cution|[ée]chantillons?|n[ée]gociations?|auditions?|envoi de l'avis|envoi du pr[ée]sent",
			FLAGS);

	/** What follows is the new value; « au lieu de lire » announces the former one. */
	private static final Pattern READ_NOW = Pattern.compile("(?<!lieu de )\\blire\\b", FLAGS);

	private static final List<String> MONTHS = List.of("janvier", "f[ée]vrier", "mars", "avril", "mai", "juin", "juillet",
			"ao[ûu]t", "septembre", "octobre", "novembre", "d[ée]cembre");

	private static final Pattern DATE = Pattern.compile("(?<!\\d)(\\d{1,2})(?:er)?\\s*(?:[/.-]\\s*(\\d{1,2})\\s*[/.-]|("
			+ String.join("|", MONTHS) + "))\\s*(20\\d{2})(?!\\d)"
			+ "(?:[\\s,(-]*(?:avant|[àa]|au plus tard)?[\\s,(-]*(\\d{1,2})\\s*(?:h(?:eures?)?|:)\\s*(\\d{2})?)?", FLAGS);

	/** How far after its subject a date still belongs to it. */
	private static final int REACH = 400;

	private DeadlineInWords() {
	}

	/**
	 * @param publishedAt day of the notice: an earlier date is a former one
	 * @return empty when the text gives no such date
	 */
	public static Optional<Instant> read(String text, LocalDate publishedAt) {
		if (text == null) {
			return Optional.empty();
		}
		LocalDateTime latest = null;
		Matcher subject = SUBJECT.matcher(text);
		while (subject.find()) {
			String after = text.substring(subject.end(), Math.min(text.length(), subject.end() + REACH));
			Matcher other = OTHER_SUBJECT.matcher(after);
			if (other.find()) {
				after = after.substring(0, other.start());
			}
			Matcher readNow = READ_NOW.matcher(after);
			if (readNow.find()) {
				after = after.substring(readNow.end());
			}
			// Without « lire », the former date is often repeated: a deadline is put off, so the latest is the new one.
			for (Matcher date = DATE.matcher(after); date.find();) {
				LocalDateTime found = value(date);
				if (found != null && (publishedAt == null || !found.toLocalDate().isBefore(publishedAt))
						&& (latest == null || found.isAfter(latest))) {
					latest = found;
				}
			}
		}
		return Optional.ofNullable(latest).map(found -> found.atZone(ClockConfiguration.ZONE).toInstant());
	}

	private static LocalDateTime value(Matcher date) {
		try {
			LocalDate day = LocalDate.of(Integer.parseInt(date.group(4)), month(date), Integer.parseInt(date.group(1)));
			// Without a time, the end of the day, so it never looks passed too early.
			LocalTime time = date.group(5) == null ? LocalTime.of(23, 59)
					: LocalTime.of(Integer.parseInt(date.group(5)), date.group(6) == null ? 0 : Integer.parseInt(date.group(6)));
			return day.atTime(time);
		}
		catch (DateTimeException ex) {
			return null;
		}
	}

	private static int month(Matcher date) {
		if (date.group(2) != null) {
			return Integer.parseInt(date.group(2));
		}
		for (int i = 0; i < MONTHS.size(); i++) {
			if (Pattern.compile(MONTHS.get(i), FLAGS).matcher(date.group(3)).matches()) {
				return i + 1;
			}
		}
		throw new IllegalStateException("Unknown month " + date.group(3));
	}

}
