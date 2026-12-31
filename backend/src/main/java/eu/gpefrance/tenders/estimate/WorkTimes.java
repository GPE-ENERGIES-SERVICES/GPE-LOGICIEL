package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * How long each work of a building takes (power, lighting, data): read in the
 * quotes of GPE without a photovoltaic plant, most of them for the labour
 * alone. They say nothing of the supplies, which stay to price.
 */
@Service
public class WorkTimes {

	/** A cable is laid as fast as one of about the same section, a tray as one of about the same width. */
	private static final double CLOSE = Math.log(1.7);

	private static final Pattern SECTION = Pattern
		.compile("\\d+\\s*[xg*]\\s*(?:\\d+\\s*[xg*]\\s*)?(\\d+(?:[.,]\\d+)?)");

	private static final Pattern WIDTH = Pattern.compile("\\b(\\d{2,3})\\s*(?:mm|[x*]\\s*\\d{2})");

	/** Counted by unit, not the laying of the thing named: only what feeds it. */
	private static final Pattern OTHER_WORK = Pattern
		.compile("^[^a-z]*(alimentations?|liaisons?|raccordements?|cables?|reprises?|essais?)\\b");

	/** The works, the first whose words are found; a work counted by unit is never read in a line of metres. */
	enum Work {

		// A workstation or a floor box is priced by what it holds: never as a single socket.
		WORKSTATION("Postes de travail", "u", null, "postes? de travail|\\d ?(x )?pc ?\\+|\\d ?(x )?rj ?(45)? ?\\+"),
		FLOOR_BOX("Boîtiers de sol et muraux", "u", null, "(boitiers?|boites?) (de sol|pc|mural)"),
		JUNCTION_BOX("Boîtes de dérivation", "u", null, "boites? de derivation"),
		BOARD("Tableaux divisionnaires", "u", null, "tableaux? divisionnaires?|^[^a-z]*(pose )?td\\b|armoires? divisionnaires?"),
		CHARGER("Bornes de recharge", "u", null, "bornes? de (re)?charge"),
		EMERGENCY_LIGHT("Éclairage de sécurité", "u", null,
				"\\bbae[sh]\\b|blocs? (autonomes?|phares?|portatifs?|de secours|d'evacuation|d'ambiance)"),
		FIRE_DETECTOR("Détecteurs incendie", "u", null, "detecteurs? (automatiques? )?(optiques?|lineaires?|thermiques?|de fumees?|incendie)"),
		CALL_POINT("Déclencheurs manuels", "u", null, "declencheurs? manuels?"),
		SOUNDER("Sirènes et flashs incendie", "u", null, "\\bsirenes?\\b|diffuseurs? (sonores?|lumineux)|^[^a-z]*flash"),
		DETECTOR("Détecteurs de présence", "u", null, "detecteurs? (de )?(presence|mouvement|knx|eclairage)"),
		INDUSTRIAL_SOCKET("Prises de puissance", "u", null,
				"(prises?|\\bpc\\b).*(industriel|\\b4p\\b|3p ?\\+|tetra|\\b(32|63|125) ?a\\b)"),
		PATCH_PANEL("Panneaux de brassage", "u", null, "(panneaux?|bandeaux?) (de brassage|\\d+ ports)"),
		RACK("Baies informatiques", "u", null, "\\bbaies? (informatiques?|de brassage|vdi|19)|^[^a-z]*baie$|repartiteur (general|informatique|vdi)"),
		DATA_SOCKET("Prises RJ45", "u", null, "(prises?|noyaux?).*rj ?45|^[^a-z]*(pose )?rj ?45"),
		SOCKET("Prises de courant", "u", null, "prises? (de )?courant|^[^a-z]*(pose )?(pc|prises?)\\b.*(2p|16 ?a|etanche|simple|double)"),
		SWITCH("Interrupteurs et commandes", "u", null,
				"\\binterrupteurs?\\b(?! (sectionneurs?|differentiels?|horaires?|crepusculaires?|generals?|general))|va.et.vient|simple allumage|boutons? poussoirs?"),
		LUMINAIRE("Luminaires", "u", null,
				"luminaires?|downlights?|\\bpaves? (led|\\d)|hublots?|reglettes?|\\bspots?\\b|\\bprojecteurs?|plafonniers?|encastres? (led|sol|ext|plafond|mural)|etanche led|tubulaires?"),
		DATA_CABLE("Câbles informatiques", "ml", null, "\\bcat(egorie)?\\.? ?[5-8]|\\b[fsu]+/?[fu]?tp\\b"),
		EARTH_CABLE("Câblette de terre", "ml", null, "cablettes?|cuivre nu"),
		TRAY("Chemins de câbles", "ml", WIDTH, "chemins? de cables?|dalles? marines?|cablofil|^[^a-z]*cdc\\b"),
		RIGID_TUBE("Tubes IRL", "ml", null, "tubes? irl|\\birl\\b"),
		POWER_CABLE("Câbles d'énergie", "ml", SECTION, "r2v|ar2v|fr-?n1|h07|\\bcables?\\b|tirage");

		final String label;

		final String unit;

		private final Pattern size;

		private final Pattern words;

		Work(String label, String unit, Pattern size, String words) {
			this.label = label;
			this.unit = unit;
			this.size = size;
			this.words = Pattern.compile(words);
		}

		/** @param unit « u » or « ml », null when the quote counts everything by unit */
		static Work of(String designation, String unit) {
			String text = WorkFamily.plain(designation);
			if (OTHER_WORK.matcher(text).find() && "u".equals(unit)) {
				return null;
			}
			if (text.contains("depose")) {
				return null;
			}
			for (Work work : values()) {
				if ((unit == null || work.unit.equals(unit)) && work.words.matcher(text).find()) {
					return work;
				}
			}
			return null;
		}

		BigDecimal size(String designation) {
			if (size == null) {
				return null;
			}
			Matcher found = size.matcher(WorkFamily.plain(designation));
			BigDecimal value = found.find() ? new BigDecimal(found.group(1).replace(',', '.')) : null;
			return value == null || value.signum() <= 0 ? null : value;
		}

	}

	private record Line(Long job, Work work, BigDecimal size, BigDecimal hours, BigDecimal hourlyCost) {
	}

	/** The hours of one unit of an item, and what an hour of this work cost in the quotes. */
	record Time(BigDecimal hours, BigDecimal hourlyCost, String text) {
	}

	private final JdbcTemplate jdbc;

	public WorkTimes(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/** The usual time of each item known, by item id. */
	Map<Long, Time> of(List<EstimateItem> items) {
		List<Line> lines = lines();
		Map<Long, Time> found = new LinkedHashMap<>();
		for (EstimateItem item : items) {
			Time time = lines.isEmpty() || CostReferences.Scope.of(item.getDesignation()) == CostReferences.Scope.SUPPLY ? null
					: time(lines, item.getDesignation(), Designations.unit(item.getUnit()));
			if (time != null) {
				found.put(item.getId(), time);
			}
		}
		return found;
	}

	private static Time time(List<Line> lines, String designation, String unit) {
		// « Tirage 3G2,5 » is counted in metres, even when the price schedule writes « U ».
		String counted = "u".equals(unit) && WorkFamily.plain(designation).startsWith("tirage") ? "ml" : unit;
		Work work = "u".equals(counted) || "ml".equals(counted) ? Work.of(designation, counted) : null;
		if (work == null || work == Work.WORKSTATION) {
			return null;
		}
		List<Line> same = lines.stream().filter(line -> line.work() == work).toList();
		BigDecimal size = work.size(designation);
		String how = "";
		if (size != null) {
			BigDecimal closest = same.stream().map(Line::size).filter(Objects::nonNull)
				.min(Comparator.comparingDouble(other -> gap(other, size))).orElse(null);
			if (closest == null || gap(closest, size) > CLOSE) {
				return null;
			}
			same = same.stream().filter(line -> line.size() != null && line.size().compareTo(closest) == 0).toList();
			how = " Taille la plus proche : " + closest.stripTrailingZeros().toPlainString().replace('.', ',')
					+ (work == Work.TRAY ? " mm." : " mm².");
		}
		else if (work == Work.POWER_CABLE) {
			// The time of a cable is that of its section.
			return null;
		}
		List<BigDecimal> jobs = byJob(same);
		if (jobs.isEmpty()) {
			return null;
		}
		List<BigDecimal> hourly = same.stream().map(Line::hourlyCost)
			.filter(value -> value != null && value.signum() > 0).toList();
		return new Time(CostReferences.median(jobs), hourly.isEmpty() ? null : CostReferences.median(hourly),
				work.label + ", temps de pose d'après "
						+ (jobs.size() == 1 ? "un seul de nos devis." : jobs.size() + " de nos devis.") + how);
	}

	/** The times known, work by work and size by size, for the pricing guide. */
	List<CostReferences.Reference> table() {
		List<CostReferences.Reference> references = new ArrayList<>();
		lines().stream()
			.filter(line -> line.work() != Work.WORKSTATION && (line.work() != Work.POWER_CABLE || line.size() != null))
			.collect(Collectors.groupingBy(line -> line.work(), java.util.TreeMap::new,
					Collectors.groupingBy(line -> line.size() == null ? BigDecimal.ZERO : line.size().stripTrailingZeros(),
							java.util.TreeMap::new, Collectors.toList())))
			.forEach((work, sizes) -> sizes.forEach((size, own) -> {
				List<BigDecimal> jobs = byJob(own);
				references.add(new CostReferences.Reference(work.label + (size.signum() == 0 ? ""
						: " " + size.toPlainString().replace('.', ',') + (work == Work.TRAY ? " mm" : " mm²")), "par " + work.unit,
						jobs.size(), null, null, null, CostReferences.median(jobs)));
			}));
		return references;
	}

	/** One value a job: a quote repeating a line counts once. */
	private static List<BigDecimal> byJob(List<Line> lines) {
		return lines.stream().collect(Collectors.groupingBy(Line::job)).values().stream()
			.map(own -> CostReferences.median(own.stream().map(Line::hours).toList())).toList();
	}

	private List<Line> lines() {
		return new ArrayList<>(jdbc.query("""
				SELECT i.import_id, i.designation, i.labor_hours, i.labor_cost
				FROM price_library_item i JOIN price_library_import m ON m.id = i.import_id
				WHERE m.quote_number IS NOT NULL AND m.power_kwc IS NULL AND i.labor_hours > 0""", (row, n) -> {
			String designation = row.getString("designation");
			// These quotes count some cables by unit: the words say what it is.
			Work work = Work.of(designation, null);
			return new Line(row.getLong("import_id"), work, work == null ? null : work.size(designation),
					row.getBigDecimal("labor_hours"), row.getBigDecimal("labor_cost"));
		}).stream().filter(line -> line.work() != null).toList());
	}

	private static double gap(BigDecimal a, BigDecimal b) {
		return Math.abs(Math.log(a.doubleValue() / b.doubleValue()));
	}

}
