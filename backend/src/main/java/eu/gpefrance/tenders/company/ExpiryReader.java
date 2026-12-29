package eu.gpefrance.tenders.company;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.FileSystemUtils;

import eu.gpefrance.tenders.document.ImageConverter;
import eu.gpefrance.tenders.document.OcrEngine;

/**
 * Reads in a document of the company from when to when it is valid
 * (« Valable du 24/09/2025 au 23/09/2026 », « valable jusqu'au », « valable
 * 6 mois »...), by plain rules, without AI. A scan is recognised first. When
 * the document does not say when it ends, the usual duration of its kind is
 * counted from its date.
 */
@Component
public class ExpiryReader {

	private static final Logger log = LoggerFactory.getLogger(ExpiryReader.class);

	/** The validity is on the first pages; the rest only brings other dates. */
	private static final int PAGES = 3;

	private static final int SCANNED_PAGES = 2;

	private static final List<String> MONTHS = List.of("janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet",
			"aout", "septembre", "octobre", "novembre", "decembre");

	private static final Map<String, Integer> NUMBERS = Map.of("un", 1, "deux", 2, "trois", 3, "quatre", 4, "cinq", 5,
			"six", 6, "douze", 12);

	private static final String DAY = "(\\d{1,2}(?:er)?(?:\\s?[/.-]\\s?\\d{1,2}\\s?[/.-]\\s?|\\s+(?:"
			+ String.join("|", MONTHS) + ")\\s+)(?:\\d{4}|\\d{2}))(?!\\d)";

	private static final Pattern PARTS = Pattern.compile("(\\d{1,2})(?:er)?[\\s/.-]+(\\d{1,2}|[a-z]+)[\\s/.-]+(\\d{2,4})");

	private static final String WEEKDAY = "(?:(?:lun|mar|mercre|jeu|vendre|same)di\\s+|dimanche\\s+)?";

	/** « Valable du … au … », « Période couverte par le certificat : … au … ». */
	private static final Pattern PERIOD = Pattern.compile(
			"(?:valable|valide|validite|couverte?s?|periode d'assurance|periode de garantie)[^.;]{0,60}?(?:\\bdu\\s+|:\\s*)"
					+ DAY + "\\s+(?:inclus\\s+)?(?:au|jusqu'au)\\s+" + DAY);

	/** « Valable jusqu'au … », « Date d'expiration : … », « Expire le … ». */
	private static final Pattern END = Pattern
		.compile("(?:valable|valide|validite|expir[a-z]*|date d'echeance)[^.;\\d]{0,50}?(?:jusqu'au|\\ble|\\bau|:|\\n)\\s*" + DAY);

	/** « Valable 6 mois », « Durée de validité : un an ». */
	private static final Pattern DURATION = Pattern.compile("(?:valable|validite)[^.;\\d]{0,40}?\\b(\\d{1,2}|"
			+ String.join("|", NUMBERS.keySet()) + ")\\s+(mois|ans?)\\b");

	/** The date of the document, the surest wording first. */
	private static final List<Pattern> ISSUED = List.of(
			Pattern.compile("\\bfait\\s+(?:a\\b[^\\n]{0,60}?\\s)?,?\\s*le\\s*:?\\s*" + WEEKDAY + DAY),
			Pattern.compile("\\bdate (?:de delivrance|d'emission|d'edition|d'etablissement)[^\\d]{0,40}" + DAY),
			Pattern.compile("\\b(?:delivree?|etablie?|emise?|editee?) le\\s*:?\\s*" + WEEKDAY + DAY),
			Pattern.compile("\\ba jour au\\s+" + DAY), Pattern.compile(",\\s*le\\s*:?\\s*" + WEEKDAY + DAY),
			Pattern.compile("(?m)^\\s*le\\s*:?\\s*" + WEEKDAY + DAY));

	private final OcrEngine ocr;

	private final ImageConverter images;

	private final Clock clock;

	public ExpiryReader(OcrEngine ocr, ImageConverter images, Clock clock) {
		this.ocr = ocr;
		this.images = images;
		this.clock = clock;
	}

	/**
	 * @param source what the dates come from, for the user to check; null when
	 * nothing was found
	 */
	public record Dates(LocalDate issuedOn, LocalDate expiresOn, String source) {

		static final Dates NONE = new Dates(null, null, null);

	}

	/**
	 * Never fails: a file that cannot be read has no dates.
	 * @param usualMonths how long such a document is accepted when it does not
	 * say it, or 0
	 */
	Dates read(Path file, int usualMonths) {
		try {
			return find(text(file), usualMonths, LocalDate.now(clock));
		}
		catch (IOException | RuntimeException ex) {
			log.warn("Dates not read in {}: {}", file.getFileName(), ex.toString());
			return Dates.NONE;
		}
	}

	private String text(Path file) throws IOException {
		String name = file.getFileName().toString().toLowerCase();
		if (name.endsWith(".pdf")) {
			return pdfText(file);
		}
		if (!ImageConverter.handles(name)) {
			// shortcut: office files are not read, add their extractor if attestations ever come as Word.
			return "";
		}
		Path folder = Files.createTempDirectory("company-dates-");
		try {
			return pdfText(images.toPdf(file, folder).pdf());
		}
		finally {
			FileSystemUtils.deleteRecursively(folder);
		}
	}

	private String pdfText(Path pdf) throws IOException {
		int pages;
		try (PDDocument document = Loader.loadPDF(pdf.toFile())) {
			PDFTextStripper stripper = new PDFTextStripper();
			stripper.setSortByPosition(true);
			stripper.setEndPage(PAGES);
			String text = stripper.getText(document);
			if (!text.isBlank()) {
				return text;
			}
			pages = document.getNumberOfPages();
		}
		StringBuilder scanned = new StringBuilder();
		for (int page = 1; page <= Math.min(pages, SCANNED_PAGES); page++) {
			scanned.append(ocr.recognise(pdf, page).text()).append('\n');
		}
		return scanned.toString();
	}

	static Dates find(String original, int usualMonths, LocalDate today) {
		String text = Normalizer.normalize(original, Normalizer.Form.NFC).replace("ﬁ", "fi").replace('’', '\'');
		String plain = plain(text);
		LocalDate issued = null;
		String issuedWords = null;
		for (Pattern pattern : ISSUED) {
			Matcher matcher = pattern.matcher(plain);
			while (issued == null && matcher.find()) {
				LocalDate day = day(matcher.group(1));
				if (day != null && !day.isAfter(today) && day.isAfter(today.minusYears(15))) {
					issued = day;
					issuedWords = words(text, matcher);
				}
			}
		}
		Matcher period = PERIOD.matcher(plain);
		while (period.find()) {
			LocalDate start = day(period.group(1));
			LocalDate end = day(period.group(2));
			if (start != null && plausible(end, start, today)) {
				return new Dates(start, end, words(text, period));
			}
		}
		Matcher ending = END.matcher(plain);
		while (ending.find()) {
			LocalDate end = day(ending.group(1));
			if (plausible(end, issued, today)) {
				return new Dates(issued, end, words(text, ending));
			}
		}
		if (issued == null) {
			return Dates.NONE;
		}
		Matcher duration = DURATION.matcher(plain);
		if (duration.find()) {
			String count = duration.group(1);
			int number = NUMBERS.containsKey(count) ? NUMBERS.get(count) : Integer.parseInt(count);
			LocalDate end = duration.group(2).equals("mois") ? issued.plusMonths(number) : issued.plusYears(number);
			return new Dates(issued, end, words(text, duration));
		}
		return usualMonths == 0 ? new Dates(issued, null, issuedWords)
				: new Dates(issued, issued.plusMonths(usualMonths),
						"Durée habituelle : %d mois. %s".formatted(usualMonths, issuedWords));
	}

	private static boolean plausible(LocalDate end, LocalDate start, LocalDate today) {
		return end != null && (start == null || end.isAfter(start)) && end.isAfter(today.minusYears(15))
				&& end.isBefore(today.plusYears(30));
	}

	/** Lower case, without accents, each letter staying at its place. */
	private static String plain(String text) {
		StringBuilder plain = new StringBuilder(text.length());
		for (int i = 0; i < text.length(); i++) {
			char letter = Normalizer.normalize(String.valueOf(text.charAt(i)), Normalizer.Form.NFD).charAt(0);
			plain.append(letter == '\u00A0' || letter == '\u202F' ? ' ' : Character.toLowerCase(letter));
		}
		return plain.toString();
	}

	private static String words(String text, Matcher found) {
		String words = text.substring(found.start(), found.end()).replaceAll("\\s+", " ").replaceAll("^[\\s,]+", "");
		return "« " + words + " »";
	}

	private static LocalDate day(String text) {
		Matcher parts = PARTS.matcher(text);
		if (!parts.matches()) {
			return null;
		}
		int month = Character.isDigit(parts.group(2).charAt(0)) ? Integer.parseInt(parts.group(2))
				: MONTHS.indexOf(parts.group(2)) + 1;
		int year = Integer.parseInt(parts.group(3));
		try {
			return LocalDate.of(year < 100 ? 2000 + year : year, month, Integer.parseInt(parts.group(1)));
		}
		catch (DateTimeException ex) {
			return null;
		}
	}

}
