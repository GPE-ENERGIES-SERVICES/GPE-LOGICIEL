package eu.gpefrance.tenders.document;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * How a quote is compared with the text of a page: case, accents, spaces and
 * punctuation, which PDF extraction often alters, do not count.
 */
public final class QuoteText {

	private static final Pattern ELLIPSIS = Pattern.compile("\\s*[\\[(]?(?:\\.{3,}|…)[\\])]?\\s*");

	private QuoteText() {
	}

	/**
	 * A quote may skip words with an ellipsis: each part must be found, in
	 * order.
	 */
	public static List<String> parts(String quote) {
		List<String> parts = new ArrayList<>();
		if (quote == null) {
			return parts;
		}
		for (String part : ELLIPSIS.split(quote)) {
			String compact = compact(part);
			if (!compact.isEmpty()) {
				parts.add(compact);
			}
		}
		return parts;
	}

	/** Letters and digits only, lower case, without accents. */
	public static String compact(String text) {
		return stripAccents(text).replaceAll("[^a-z0-9]", "");
	}

	public static String stripAccents(String text) {
		return Normalizer.normalize(text, Normalizer.Form.NFKD)
			.replaceAll("\\p{M}", "")
			.replace("\u00AD", "")
			.toLowerCase(Locale.ROOT);
	}

}
