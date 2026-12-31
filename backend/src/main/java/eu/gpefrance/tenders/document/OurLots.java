package eu.gpefrance.tenders.document;

import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import eu.gpefrance.tenders.filter.DomainRules;

/**
 * Which lots of a consultation are in our trades, for any file: from the lots of the notice, the names of the files
 * and their folders, then the rules of the consultation. A lot is left out only when it is clearly another trade and
 * another one is ours; a doubt keeps it.
 */
public final class OurLots {

	public enum Trade {

		OURS, OTHER, UNKNOWN

	}

	/** The pieces written for one trade, whose name alone may say which one. */
	private static final List<PieceType> BY_TRADE = List.of(PieceType.CCTP, PieceType.DPGF, PieceType.BPU, PieceType.DQE);

	/** « lot 9 », « lot n 09 », « lot09elec », « l09 », once normalized. */
	private static final Pattern LOT = Pattern.compile("\\b(?:lot ?(?:no? ?)?0*(\\d{1,3})(?!\\d)|l0*(\\d{2})\\b)");

	/** « lots 1 a 3 », « lot 9 et 10 », « tous corps d etat »: about several. */
	private static final Pattern SEVERAL = Pattern
		.compile("\\blots\\b|\\blot ?(?:no? ?)?\\d{1,3} (?:et|a|au) (?:lot ?)?(?:no? ?)?\\d|\\btous (?:les )?(?:lots|corps)\\b");

	/** The number a title starts with, « Lot n°11 : Electricité » or « 04 - Plomberie »: the notice often counts otherwise. */
	private static final Pattern TITLE = Pattern
		.compile("(?iu)^\\W*(?:lot\\s*(?:n\\s*[°ºo]?)?\\s*0*(\\d{1,3})(?!\\d)|0*(\\d{1,3})\\s*[:\\-–—]\\s*(?=\\p{L}))");

	/** A line of the rules naming a lot and its title. */
	private static final Pattern LINE = Pattern
		.compile("(?imu)^\\W*lot\\s*(?:n\\s*[°ºo]?)?\\s*0*(\\d{1,3})(?!\\d)[\\s:\\-–—|.]*(\\p{L}.{3,120})$");

	private static final Pattern NUMBER = Pattern.compile("\\d{1,4}");

	/** What the files call our trades, besides the words of the domains. */
	private static final Pattern SHORT = Pattern.compile("\\b(?:elec|elect|cfo|cfa|cfocfa|pv)\\b");

	// shortcut: the trades met in the lots of the collected notices, to complete with those still in doubt.
	private static final Pattern OTHER_TRADES = Pattern.compile("\\b(?:menuis|plomberie|sanitaire|peintur|gros o?e?uvre|"
			+ "maconn|serrurer|metaller|charpent|couvertur|zinguer|etanch|chauffag|ventil|climatis|cvc|vmc|platrer|cloison|"
			+ "doublage|faux plafond|plafond|carrelag|faienc|revetement|sols?\\b|parquet|bardag|facade|ravalement|isolation|"
			+ "desamiant|deplomb|demolit|curage|deconstruct|terrassement|vrd|voirie|assainiss|espaces? verts?|paysag|"
			+ "plantation|cloture|ascens|elevat|clos couvert|ossature|fondation|geotherm|forage|occultation|cuisine|"
			+ "mobilier|agencement|signaletique|nettoyage|echafaud|vitrer|miroiter)");

	/** @param sure whether the title of the notice says the trade */
	private record Lot(String noticeNumber, String title, Trade trade, boolean sure) {
	}

	private final Map<Integer, Lot> lots;

	private final boolean oursKnown;

	private OurLots(Map<Integer, Lot> lots, boolean oursKnown) {
		this.lots = lots;
		this.oursKnown = oursKnown;
	}

	/** The lots of the file of these documents. */
	static OurLots of(List<Document> documents, DocumentPageRepository pages) {
		Dossier dossier = documents.isEmpty() ? null : documents.getFirst().getDossier();
		if (dossier == null) {
			return new OurLots(Map.of(), false);
		}
		List<String> names = documents.stream().map(Document::getFileName).toList();
		List<String> schedules = documents.stream()
			.filter(document -> BY_TRADE.contains(document.getPieceType()))
			.map(Document::getFileName)
			.toList();
		return of(pages, dossier.getId(), names, schedules);
	}

	/** The lots of the file an analysis read, from the names of its documents. */
	public static OurLots of(DocumentPageRepository pages, Long dossierId, List<String> names, List<String> byTrade) {
		List<Object[]> notice = pages.lots(dossierId);
		return of(notice, names, byTrade, notice.isEmpty() ? pages.rules(dossierId) : List.of());
	}

	/**
	 * @param notice number and title of each lot of the notice
	 * @param names every file, with its folders
	 * @param byTrade those written for one trade: CCTP and price schedules
	 * @param rules the text of the rules of the consultation, read when the notice names no lot
	 */
	static OurLots of(List<Object[]> notice, List<String> names, List<String> byTrade, Collection<String> rules) {
		Map<Integer, Lot> lots = new TreeMap<>();
		for (Object[] lot : notice) {
			String number = (String) lot[0];
			String title = (String) lot[1];
			Matcher written = TITLE.matcher(title == null ? "" : title);
			Matcher counted = NUMBER.matcher(number);
			Integer key = written.find() ? Integer.valueOf(written.group(1) != null ? written.group(1) : written.group(2))
					: counted.find() ? Integer.valueOf(counted.group()) : null;
			if (key != null) {
				lots.putIfAbsent(key, new Lot(number, title, trade(title), trade(title) != Trade.UNKNOWN));
			}
		}
		for (String text : rules) {
			Matcher line = LINE.matcher(text);
			while (line.find()) {
				add(lots, Integer.valueOf(line.group(1)), line.group(2).strip(), line.group(2).strip());
			}
		}
		for (String name : names) {
			for (String part : parts(name)) {
				Integer lot = single(part);
				if (lot != null) {
					add(lots, lot, null, part);
				}
			}
		}
		return new OurLots(lots, lots.values().stream().anyMatch(lot -> lot.trade() == Trade.OURS)
				|| byTrade.stream().anyMatch(name -> trade(parts(name).getFirst()) == Trade.OURS));
	}

	/** What the notice says of a lot prevails; elsewhere, one mention of our trades is enough. */
	private static void add(Map<Integer, Lot> lots, Integer number, String title, String text) {
		Lot known = lots.get(number);
		Trade trade = trade(text);
		if (known == null) {
			lots.put(number, new Lot(null, title, trade, false));
		}
		else if (!known.sure() && (known.trade() == Trade.UNKNOWN || trade == Trade.OURS)) {
			lots.put(number, new Lot(known.noticeNumber(), known.title() == null ? title : known.title(), trade, false));
		}
	}

	/** The trade a document is about, by its lot or else by its name; UNKNOWN when none of ours was recognised. */
	public Trade tradeOf(String fileName, PieceType type) {
		if (!oursKnown) {
			return Trade.UNKNOWN;
		}
		Integer lot = lotOf(fileName);
		if (lot != null) {
			return lots.containsKey(lot) ? lots.get(lot).trade() : Trade.UNKNOWN;
		}
		String name = parts(fileName).getFirst();
		// A contract not cut by lots takes all its trades.
		return lots.size() > 1 && BY_TRADE.contains(type) && !SEVERAL.matcher(name).find() ? trade(name) : Trade.UNKNOWN;
	}

	boolean oursKnown() {
		return oursKnown;
	}

	/** The number the notice gives to the lot a document is about, null when it names none. */
	public String noticeNumber(String fileName) {
		Integer lot = lotOf(fileName);
		return lot == null || !lots.containsKey(lot) ? null : lots.get(lot).noticeNumber();
	}

	/** Why a document of another trade is left out, for the user. */
	String reason(String fileName) {
		Integer lot = lotOf(fileName);
		if (lot == null) {
			return "Autre corps d'état : pas dans vos métiers";
		}
		String title = lots.get(lot).title();
		return "Lot " + lot + (title == null ? "" : " (" + TITLE.matcher(title).replaceFirst("").replaceFirst("^\\W+", "")
				+ ")") + " : pas dans vos métiers";
	}

	/** The one lot a document is about, by its name or else by the closest folder naming one. */
	static Integer lotOf(String fileName) {
		for (String part : parts(fileName)) {
			if (SEVERAL.matcher(part).find()) {
				return null;
			}
			if (LOT.matcher(part).find()) {
				return single(part);
			}
		}
		return null;
	}

	static Trade trade(String text) {
		String words = DocumentTriage.normalize(text == null ? "" : text);
		if (!DomainRules.of(words, List.of()).isEmpty() || SHORT.matcher(words).find()) {
			return Trade.OURS;
		}
		return OTHER_TRADES.matcher(words).find() ? Trade.OTHER : Trade.UNKNOWN;
	}

	private static Integer single(String part) {
		TreeSet<Integer> numbers = new TreeSet<>();
		Matcher lot = LOT.matcher(part);
		while (lot.find()) {
			numbers.add(Integer.valueOf(lot.group(1) != null ? lot.group(1) : lot.group(2)));
		}
		return numbers.size() == 1 && !SEVERAL.matcher(part).find() ? numbers.first() : null;
	}

	/** The name of a file without its extension, then its folders from the closest, each normalized. */
	private static List<String> parts(String fileName) {
		String path = fileName.replace('\\', '/');
		int dot = path.lastIndexOf('.');
		List<String> parts = new ArrayList<>(
				List.of((dot > path.lastIndexOf('/') ? path.substring(0, dot) : path).split("/")));
		Collections.reverse(parts);
		return parts.stream().map(DocumentTriage::normalize).toList();
	}

}
