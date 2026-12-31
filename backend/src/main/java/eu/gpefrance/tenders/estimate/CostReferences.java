package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import eu.gpefrance.tenders.ClockConfiguration;

/**
 * What the works of a photovoltaic job cost GPE, read by plain code in its own
 * quotes of the price library: a line counted by unit or by metre takes the
 * usual cost of its family; a lump sum, those of the jobs closest in size,
 * brought to the power of the job. No AI, and nothing invented: a family met
 * in fewer than two quotes proposes nothing.
 */
@Service
public class CostReferences {

	/** Below, a cost is one job, not a habit. */
	static final int MIN_JOBS = 2;

	/** The jobs closest in size a lump sum is read on. */
	static final int CLOSEST = 5;

	/** Counted by unit beyond this, a line is about pieces, not about switchboards or structures as a whole. */
	private static final BigDecimal MAX_LUMPS = new BigDecimal(4);

	private static final BigDecimal DEFAULT_WC = new BigDecimal("450");

	private static final Pattern WC = Pattern.compile("(\\d{3})\\s*wc\\b");

	private static final Pattern KW = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:kva|kwc?|ktl|k)\\b");

	private static final Pattern SECTION = Pattern.compile("(\\d+)\\s*[xg*]\\s*(\\d+(?:[.,]\\d+)?)(?:\\s*[xg*]\\s*(\\d+(?:[.,]\\d+)?))?");

	private static final Pattern PHOTOVOLTAIC = Pattern.compile("photovolt|\\bpv\\b|solaire|onduleur|kwc");

	/** What « Pose de la centrale » lays, unless a line of the schedule already pays its labour. */
	private static final Set<WorkFamily> LAID = EnumSet.of(WorkFamily.MODULE, WorkFamily.STRUCTURE, WorkFamily.INVERTER,
			WorkFamily.CABLE_TRAY, WorkFamily.CABLE_AC, WorkFamily.CABLE_DC, WorkFamily.EARTHING, WorkFamily.SWITCHBOARD,
			WorkFamily.EMERGENCY_STOP, WorkFamily.SUPERVISION, WorkFamily.SIGNAGE);

	private final JdbcTemplate jdbc;

	private final PricingSettingsRepository settings;

	private final Clock clock;

	public CostReferences(JdbcTemplate jdbc, PricingSettingsRepository settings, Clock clock) {
		this.jdbc = jdbc;
		this.settings = settings;
		this.clock = clock;
	}

	/** Whether a line asks for the supply, the labour or both. */
	enum Scope {

		SUPPLY, LABOR, BOTH;

		static Scope of(String designation) {
			String text = WorkFamily.plain(designation);
			boolean supply = text.contains("fourni");
			if (supply && !Pattern.compile("\\bpos(e|es|ee|ees)\\b|mise en oeuvre|install").matcher(text).find()) {
				return SUPPLY;
			}
			return !supply && text.matches("^[^a-z]*pose\\b.*") ? LABOR : BOTH;
		}

	}

	/**
	 * A line of a quote, its cost brought to this year.
	 * @param carport the job is a car park shelter: its structure costs several times that of a roof
	 * @param supplied the quote holds the price of supplies, or is about a photovoltaic plant
	 */
	record Line(Long job, BigDecimal kwc, LocalDate date, String designation, String unit, BigDecimal quantity,
			BigDecimal cost, BigDecimal hours, BigDecimal hourlyCost, WorkFamily family, boolean carport,
			boolean supplied) {

		boolean comparable(boolean carport) {
			return family != WorkFamily.STRUCTURE || this.carport == carport;
		}

	}

	/** What one job spent on a family: supplies in euros, labour in hours. */
	private record Spent(Long job, BigDecimal kwc, BigDecimal cost, BigDecimal hours) {
	}

	/**
	 * The cost of one unit of an item.
	 * @param hourlyCost what an hour of this work cost in the quotes, to choose the rate of GPE closest to it
	 */
	public record Cost(BigDecimal supply, BigDecimal hours, BigDecimal hourlyCost, LocalDate date, String text) {
	}

	/**
	 * A line of the reference table.
	 * @param cost null when only the hours are known (labour alone)
	 * @param basis what the figures are counted for: « par kWc », « forfait », « par u », « par ml »
	 */
	public record Reference(String family, String basis, int jobs, BigDecimal costLow, BigDecimal cost, BigDecimal costHigh,
			BigDecimal hours) {
	}

	/** @param supplyCoefficient the usual sale coefficient of the quotes on supplies, null without quote */
	public record Table(int quotes, BigDecimal supplyCoefficient, BigDecimal laborCoefficient, BigDecimal hourlyCost,
			List<Reference> references) {
	}

	/**
	 * The power installed by a job, in kWc: its modules × their power (450 Wc
	 * unless written).
	 * @return null when no line counts modules
	 */
	static <T> BigDecimal power(List<T> lines, Function<T, String> designation, Function<T, String> unit,
			Function<T, BigDecimal> quantity) {
		BigDecimal supplied = BigDecimal.ZERO;
		BigDecimal laid = BigDecimal.ZERO;
		for (T line : lines) {
			BigDecimal count = quantity.apply(line);
			if (count == null || count.signum() <= 0 || !"u".equals(Designations.unit(unit.apply(line)))
					|| WorkFamily.of(designation.apply(line)) != WorkFamily.MODULE) {
				continue;
			}
			Matcher written = WC.matcher(WorkFamily.plain(designation.apply(line)));
			BigDecimal watts = count.multiply(written.find() ? new BigDecimal(written.group(1)) : DEFAULT_WC);
			// « Fourniture des modules » then « Pose des modules »: the same modules, counted once.
			if (Scope.of(designation.apply(line)) == Scope.LABOR) {
				laid = laid.add(watts);
			}
			else {
				supplied = supplied.add(watts);
			}
		}
		BigDecimal watts = supplied.max(laid);
		return watts.signum() == 0 ? null : watts.divide(new BigDecimal(1000), 2, RoundingMode.HALF_UP);
	}

	/** The usual cost of each item of a photovoltaic estimate the quotes of GPE know, by item id. */
	Map<Long, Cost> of(Estimate estimate) {
		List<EstimateItem> items = photovoltaic(estimate.getItems());
		if (items.isEmpty()) {
			return Map.of();
		}
		boolean carport = items.stream()
			.anyMatch(item -> WorkFamily.plain(item.getChapter() + " " + item.getDesignation()).contains("ombriere"));
		List<Line> lines = lines().stream().filter(line -> line.comparable(carport)).toList();
		BigDecimal kwc = power(estimate.getItems(), EstimateItem::getDesignation, EstimateItem::getUnit,
				EstimateItem::getQuantity);
		if (kwc == null) {
			kwc = jdbc.query("SELECT requested_kwc FROM technical_choice WHERE tender_id = ?",
					(row, n) -> row.getBigDecimal(1), estimate.getTenderId())
				.stream()
				.filter(Objects::nonNull)
				.findFirst()
				.orElse(null);
		}
		Map<Long, Cost> found = new HashMap<>();
		Map<WorkFamily, List<EstimateItem>> lumps = new EnumMap<>(WorkFamily.class);
		Map<Set<WorkFamily>, List<EstimateItem>> gathered = new LinkedHashMap<>();
		List<EstimateItem> layings = new ArrayList<>();
		// The families a priced line already pays, and those whose labour it pays.
		Set<WorkFamily> paid = EnumSet.noneOf(WorkFamily.class);
		Set<WorkFamily> laid = EnumSet.noneOf(WorkFamily.class);
		for (EstimateItem item : items) {
			if (item.getPriceMode() == PriceMode.TEXT) {
				continue;
			}
			String unit = Designations.unit(item.getUnit());
			boolean lump = !"ml".equals(unit) && !"m2".equals(unit) && !isPiece(item, unit);
			if (lump && WorkFamily.isLaying(item.getDesignation())) {
				layings.add(item);
				continue;
			}
			Set<WorkFamily> several = lump ? WorkFamily.wiring(item.getDesignation()) : Set.of();
			if (!several.isEmpty()) {
				gathered.computeIfAbsent(several, key -> new ArrayList<>()).add(item);
				continue;
			}
			WorkFamily family = WorkFamily.of(item.getDesignation());
			if (family == null) {
				continue;
			}
			Cost cost = byUnit(lines, family, unit, item, kwc);
			if (cost != null) {
				found.put(item.getId(), cost);
				paid.add(family);
				if (cost.hours().signum() > 0) {
					laid.add(family);
				}
			}
			else if (family != WorkFamily.MODULE && lump) {
				lumps.computeIfAbsent(family, key -> new ArrayList<>()).add(item);
			}
		}
		for (Map.Entry<WorkFamily, List<EstimateItem>> lump : lumps.entrySet()) {
			WorkFamily family = lump.getKey();
			byJob(lines.stream().filter(line -> line.family() == family).toList(), family.label, family.scaled,
					isBought(family), null, lump.getValue(), kwc, found);
			note(EnumSet.of(family), lump.getValue(), found, paid, laid);
		}
		for (Map.Entry<Set<WorkFamily>, List<EstimateItem>> cabling : gathered.entrySet()) {
			Set<WorkFamily> left = EnumSet.copyOf(cabling.getKey());
			left.removeAll(paid);
			byJob(lines.stream().filter(line -> left.contains(line.family())).toList(),
					left.stream().map(family -> family.label).collect(java.util.stream.Collectors.joining(" + ")), true, false,
					null, cabling.getValue(), kwc, found);
			note(left, cabling.getValue(), found, paid, laid);
		}
		Set<WorkFamily> toLay = EnumSet.copyOf(LAID);
		toLay.removeAll(laid);
		byJob(lines.stream()
			.filter(line -> line.hours().signum() > 0
					&& (toLay.contains(line.family()) || WorkFamily.isLaying(line.designation())))
			.toList(), "Pose du matériel fourni sur les autres lignes", true, false, Scope.LABOR, layings, kwc, found);
		return found;
	}

	/** « 124 connecteurs », « un disjoncteur »: pieces, whose price is not what a job spends on the whole family. */
	private static boolean isPiece(EstimateItem item, String unit) {
		return "u".equals(unit) && item.getQuantity() != null && item.getQuantity().compareTo(MAX_LUMPS) > 0
				|| WorkFamily.isPart(item.getDesignation());
	}

	/** Modules, inverters or a structure may be given by the client: a job without their price says nothing of it. */
	private static boolean isBought(WorkFamily family) {
		return family == WorkFamily.MODULE || family == WorkFamily.INVERTER || family == WorkFamily.STRUCTURE;
	}

	private static void note(Set<WorkFamily> families, List<EstimateItem> items, Map<Long, Cost> found,
			Set<WorkFamily> paid, Set<WorkFamily> laid) {
		List<Cost> costs = items.stream().map(item -> found.get(item.getId())).filter(Objects::nonNull).toList();
		if (!costs.isEmpty()) {
			paid.addAll(families);
		}
		if (costs.stream().anyMatch(cost -> cost.hours().signum() > 0)) {
			laid.addAll(families);
		}
	}

	/**
	 * The items of the photovoltaic part: a whole schedule of it, or, in a
	 * schedule of electricity, only what is under its name. « Tableau
	 * divisionnaire » of a school says nothing about kWc.
	 */
	private static List<EstimateItem> photovoltaic(List<EstimateItem> items) {
		boolean modules = items.stream()
			.map(item -> WorkFamily.of(item.getDesignation()))
			.anyMatch(family -> family == WorkFamily.MODULE || family == WorkFamily.INVERTER);
		if (!modules) {
			return List.of();
		}
		long known = items.stream().filter(item -> WorkFamily.of(item.getDesignation()) != null).count();
		if (known * 2 >= items.size()) {
			return items;
		}
		return items.stream()
			.filter(item -> PHOTOVOLTAIC.matcher(WorkFamily.plain(item.getChapter() + " " + item.getDesignation())).find())
			.toList();
	}

	/** A line counted by unit or by metre: the usual cost of the same thing, job by job. */
	private Cost byUnit(List<Line> lines, WorkFamily family, String unit, EstimateItem item, BigDecimal kwc) {
		boolean counted = switch (family) {
			case MODULE, INVERTER, EMERGENCY_STOP, DRAW_PIT -> "u".equals(unit);
			case CABLE_TRAY, CABLE_DC, CABLE_AC, EARTHING, TRENCH, DUCT -> "ml".equals(unit);
			default -> false;
		};
		if (!counted) {
			return null;
		}
		List<Line> same = lines.stream().filter(line -> line.family() == family && unit.equals(line.unit())).toList();
		String size = "";
		if (family == WorkFamily.CABLE_AC) {
			// The price of a cable is that of its section: another one says nothing.
			String section = section(item.getDesignation());
			same = section == null ? List.of()
					: same.stream().filter(line -> section.equals(section(line.designation()))).toList();
		}
		else if (family == WorkFamily.INVERTER) {
			BigDecimal power = inverterPower(item.getDesignation(), kwc, item.getQuantity());
			if (power == null) {
				return null;
			}
			Map<Line, BigDecimal> powers = new LinkedHashMap<>();
			for (Line line : same) {
				BigDecimal other = inverterPower(line.designation(), line.kwc(), line.quantity());
				if (other != null && line.cost().signum() > 0) {
					powers.put(line, other);
				}
			}
			same = powers.keySet().stream().sorted(Comparator.comparingDouble(line -> gap(powers.get(line), power)))
				.limit(CLOSEST).toList();
			size = " Puissance proche de " + figure(power) + " kW.";
		}
		Scope scope = Scope.of(item.getDesignation());
		// One value a job: a quote repeating the line for three buildings counts once.
		List<Spent> jobs = new ArrayList<>();
		same.stream().collect(java.util.stream.Collectors.groupingBy(Line::job, LinkedHashMap::new,
				java.util.stream.Collectors.toList())).forEach((job, own) -> jobs.add(new Spent(job, own.getFirst().kwc(),
						median(own.stream().map(Line::cost).filter(value -> value.signum() > 0).toList()),
						median(own.stream().map(Line::hours).filter(value -> value.signum() > 0).toList()))));
		return cost(family.label, isBought(family), scope, jobs, same, BigDecimal.ONE, " Compté par " + unit + "." + size);
	}

	/**
	 * The lump sums of a family, or of several under one price: what the jobs closest in size spent on it as a
	 * whole, brought to this power, shared between the lines of the schedule
	 * that ask for it, so that nothing is counted twice.
	 * @param same the lines of the quotes about it
	 * @param asked what the items ask for, null to read it in their words
	 */
	private static void byJob(List<Line> same, String label, boolean scaled, boolean bought, Scope asked,
			List<EstimateItem> items, BigDecimal kwc, Map<Long, Cost> found) {
		if (kwc == null && scaled) {
			return;
		}
		List<Spent> jobs = spent(same).stream()
			.filter(job -> job.kwc() != null)
			.sorted(Comparator.comparingDouble(job -> kwc == null ? 0 : gap(job.kwc(), kwc)))
			.limit(CLOSEST)
			.map(job -> scaled
					? new Spent(job.job(), job.kwc(), scale(job.cost(), kwc, job.kwc()), scale(job.hours(), kwc, job.kwc()))
					: job)
			.toList();
		Function<EstimateItem, Scope> scopes = item -> asked == null ? Scope.of(item.getDesignation()) : asked;
		long supplies = items.stream().filter(item -> scopes.apply(item) != Scope.LABOR).count();
		long labors = items.stream().filter(item -> scopes.apply(item) != Scope.SUPPLY).count();
		for (EstimateItem item : items) {
			Scope scope = scopes.apply(item);
			long share = scope == Scope.LABOR ? labors : scope == Scope.SUPPLY ? supplies : Math.max(supplies, labors);
			BigDecimal parts = BigDecimal.valueOf(share)
				.multiply(item.getQuantity() == null || item.getQuantity().signum() <= 0 ? BigDecimal.ONE
						: item.getQuantity());
			String how = (scaled ? " Ramené à " + figure(kwc) + " kWc." : " Forfait.")
					+ (share > 1 ? " Réparti sur " + share + " lignes." : "");
			Cost cost = cost(label, bought, scope, jobs, same, parts, how);
			if (cost != null) {
				found.put(item.getId(), cost);
			}
		}
	}

	/** @param bought a job without supplies on these lines is left out (isBought) */
	private static Cost cost(String label, boolean bought, Scope scope, List<Spent> jobs, List<Line> lines,
			BigDecimal parts, String how) {
		List<BigDecimal> costs = jobs.stream().map(Spent::cost).filter(value -> !bought || value.signum() > 0).toList();
		List<BigDecimal> hours = jobs.stream().map(Spent::hours).toList();
		if (jobs.size() < MIN_JOBS || (scope != Scope.LABOR && bought && costs.size() < MIN_JOBS)) {
			return null;
		}
		BigDecimal supply = scope == Scope.LABOR ? BigDecimal.ZERO
				: median(costs).divide(parts, 2, RoundingMode.HALF_UP);
		BigDecimal time = scope == Scope.SUPPLY ? BigDecimal.ZERO : median(hours).divide(parts, 4, RoundingMode.HALF_UP);
		if (supply.signum() == 0 && time.signum() == 0) {
			return null;
		}
		List<Long> used = jobs.stream().map(Spent::job).toList();
		LocalDate date = lines.stream().filter(line -> used.contains(line.job())).map(Line::date)
			.filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
		List<BigDecimal> hourly = lines.stream().filter(line -> used.contains(line.job()) && line.hours().signum() > 0)
			.map(Line::hourlyCost).filter(value -> value != null && value.signum() > 0).toList();
		String range = costs.isEmpty() || supply.signum() == 0 ? ""
				: low(costs).compareTo(high(costs)) == 0 ? " matériel à " + figure(low(costs)) + " €."
						: " matériel de " + figure(low(costs)) + " à " + figure(high(costs)) + " €.";
		return new Cost(supply, time, hourly.isEmpty() ? null : median(hourly), date, label + ", d'après "
				+ jobs.size() + " de nos devis :" + (range.isEmpty() ? " main-d'œuvre seule." : range) + how);
	}

	/** The usual figures of the quotes, family by family, for the pricing guide. */
	public Table table() {
		List<Line> lines = lines().stream().filter(line -> line.comparable(false)).toList();
		List<Reference> references = new ArrayList<>();
		for (WorkFamily family : WorkFamily.values()) {
			List<Line> own = lines.stream().filter(line -> line.family() == family).toList();
			for (String unit : List.of("u", "ml")) {
				boolean counted = "ml".equals(unit) ? family != WorkFamily.CABLE_AC
						: family == WorkFamily.MODULE || family == WorkFamily.INVERTER || family == WorkFamily.DRAW_PIT
								|| family == WorkFamily.EMERGENCY_STOP;
				if (counted) {
					add(references, family, "par " + unit, own.stream()
						.filter(line -> unit.equals(line.unit()) && line.cost().signum() > 0)
						.collect(java.util.stream.Collectors.groupingBy(Line::job))
						.entrySet()
						.stream()
						.map(job -> new Spent(job.getKey(), null, median(job.getValue().stream().map(Line::cost).toList()),
								median(job.getValue().stream().map(Line::hours).toList())))
						.toList());
				}
			}
			if (family != WorkFamily.MODULE) {
				add(references, family, family.scaled ? "par kWc" : "forfait", spent(own).stream()
					.filter(job -> job.kwc() != null)
					.map(job -> family.scaled ? new Spent(job.job(), job.kwc(), scale(job.cost(), BigDecimal.ONE, job.kwc()),
							scale(job.hours(), BigDecimal.ONE, job.kwc())) : job)
					.toList());
			}
		}
		Map<String, Object> usual = jdbc.queryForMap("""
				SELECT count(DISTINCT m.id) AS quotes,
				       percentile_cont(0.5) WITHIN GROUP (ORDER BY i.supply_coefficient) FILTER (WHERE i.unit_cost > 0) AS supply,
				       percentile_cont(0.5) WITHIN GROUP (ORDER BY i.labor_coefficient) FILTER (WHERE i.labor_hours > 0) AS labor,
				       percentile_cont(0.5) WITHIN GROUP (ORDER BY i.labor_cost) FILTER (WHERE i.labor_hours > 0) AS hourly
				FROM price_library_import m JOIN price_library_item i ON i.import_id = m.id
				WHERE m.quote_number IS NOT NULL""");
		return new Table(((Number) usual.get("quotes")).intValue(), rounded(usual.get("supply")),
				rounded(usual.get("labor")), rounded(usual.get("hourly")), references);
	}

	private static void add(List<Reference> references, WorkFamily family, String basis, List<Spent> jobs) {
		List<BigDecimal> costs = jobs.stream().map(Spent::cost).toList();
		if (jobs.size() >= MIN_JOBS) {
			references.add(new Reference(family.label, basis, jobs.size(), cents(low(costs)), cents(median(costs)),
					cents(high(costs)), cents(median(jobs.stream().map(Spent::hours).toList()))));
		}
	}

	/** Each job's spending on the lines given, the quantities counted. */
	private static List<Spent> spent(List<Line> lines) {
		Map<Long, Spent> jobs = new LinkedHashMap<>();
		for (Line line : lines) {
			BigDecimal quantity = line.quantity() == null ? BigDecimal.ONE : line.quantity();
			jobs.merge(line.job(),
					new Spent(line.job(), line.kwc(), line.cost().multiply(quantity), line.hours().multiply(quantity)),
					(a, b) -> new Spent(a.job(), a.kwc(), a.cost().add(b.cost()), a.hours().add(b.hours())));
		}
		return List.copyOf(jobs.values());
	}

	private List<Line> lines() {
		BigDecimal rate = settings.current().getPriceIndexRate();
		int year = LocalDate.now(clock.withZone(ClockConfiguration.ZONE)).getYear();
		return jdbc.query("""
				SELECT i.import_id, m.power_kwc, m.quote_date, m.price_year, i.designation, i.unit, i.quantity, i.unit_cost,
				       i.labor_hours, i.labor_cost, sum(coalesce(i.unit_cost, 0)) OVER (PARTITION BY i.import_id) AS supplies,
				       bool_or(coalesce(i.chapter, '') || i.designation ~* 'ombri[eè]re') OVER (PARTITION BY i.import_id) AS carport
				FROM price_library_item i JOIN price_library_import m ON m.id = i.import_id
				WHERE m.quote_number IS NOT NULL ORDER BY m.quote_date DESC NULLS LAST, i.id""",
				(row, n) -> new Line(row.getLong("import_id"), row.getBigDecimal("power_kwc"),
						row.getObject("quote_date", LocalDate.class), row.getString("designation"),
						Designations.unit(row.getString("unit")), row.getBigDecimal("quantity"),
						PriceLibraryService.indexed(zero(row.getBigDecimal("unit_cost")), (Integer) row.getObject("price_year"),
								rate, year),
						zero(row.getBigDecimal("labor_hours")), row.getBigDecimal("labor_cost"),
						WorkFamily.of(row.getString("designation")), row.getBoolean("carport"),
						row.getBigDecimal("supplies").signum() > 0 || row.getBigDecimal("power_kwc") != null))
			.stream()
			// A quote for the labour alone would say that the supplies cost nothing (see WorkTimes).
			.filter(Line::supplied)
			.toList();
	}

	/** « 4x2x150 », « 5G25 » : the conductors and the section, in one writing. */
	private static String section(String designation) {
		Matcher found = SECTION.matcher(WorkFamily.plain(designation));
		return !found.find() ? null
				: (found.group(1) + "x" + found.group(2) + (found.group(3) == null ? "" : "x" + found.group(3)))
					.replace('.', ',');
	}

	/** The power written, or the power of the job shared between its inverters. */
	private static BigDecimal inverterPower(String designation, BigDecimal kwc, BigDecimal quantity) {
		Matcher written = KW.matcher(WorkFamily.plain(designation));
		if (written.find()) {
			BigDecimal power = new BigDecimal(written.group(1).replace(',', '.'));
			return power.signum() > 0 ? power : null;
		}
		return kwc == null || quantity == null || quantity.signum() <= 0 ? null
				: kwc.divide(quantity, 2, RoundingMode.HALF_UP);
	}

	/** How far two sizes are, as a ratio: 50 is as far from 100 as 200. */
	private static double gap(BigDecimal a, BigDecimal b) {
		return Math.abs(Math.log(a.doubleValue() / b.doubleValue()));
	}

	private static BigDecimal scale(BigDecimal value, BigDecimal kwc, BigDecimal from) {
		return value.multiply(kwc).divide(from, 4, RoundingMode.HALF_UP);
	}

	static BigDecimal median(List<BigDecimal> values) {
		if (values.isEmpty()) {
			return BigDecimal.ZERO;
		}
		List<BigDecimal> sorted = values.stream().sorted().toList();
		int middle = sorted.size() / 2;
		return sorted.size() % 2 == 1 ? sorted.get(middle)
				: sorted.get(middle - 1).add(sorted.get(middle)).divide(new BigDecimal(2), 4, RoundingMode.HALF_UP);
	}

	private static BigDecimal low(List<BigDecimal> values) {
		return values.stream().min(Comparator.naturalOrder()).orElse(BigDecimal.ZERO);
	}

	private static BigDecimal high(List<BigDecimal> values) {
		return values.stream().max(Comparator.naturalOrder()).orElse(BigDecimal.ZERO);
	}

	private static BigDecimal cents(BigDecimal value) {
		return value.setScale(2, RoundingMode.HALF_UP);
	}

	private static BigDecimal rounded(Object value) {
		return value == null ? null : cents(new BigDecimal(value.toString()));
	}

	private static BigDecimal zero(BigDecimal value) {
		return value == null ? BigDecimal.ZERO : value;
	}

	/** Whole from 100 up, two decimals below, written in French. */
	private static String figure(BigDecimal value) {
		return value.compareTo(new BigDecimal(100)) >= 0 ? value.setScale(0, RoundingMode.HALF_UP).toPlainString()
				: value.setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString().replace('.', ',');
	}

}
