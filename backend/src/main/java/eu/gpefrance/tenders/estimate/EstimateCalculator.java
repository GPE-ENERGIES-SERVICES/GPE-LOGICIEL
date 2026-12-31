package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;

/**
 * The figures of an estimate, by plain code: no AI, nothing estimated. The
 * costs of an item are those of one of its units.
 * <ul>
 * <li>cost of a component = quantity x unit cost x (1 + waste), 4 decimals</li>
 * <li>sale of a component = its cost x its coefficient, or the coefficient of
 * the estimate for its type</li>
 * <li>unit price of an item = sum of the sales rounded to the cent, or the
 * price entered (FIXED), or none (TEXT: PM, inclus...)</li>
 * <li>amount = unit price x quantity, rounded to the cent</li>
 * <li>VAT computed on the total excluding tax, not line by line; options are
 * totalled apart</li>
 * </ul>
 * Rounding is half up. A value missing is never replaced: the item stays
 * without price and is counted as incomplete.
 */
final class EstimateCalculator {

	private static final int COST_SCALE = 4;

	private EstimateCalculator() {
	}

	record Cost(ComponentType type, BigDecimal quantity, BigDecimal unitCost, BigDecimal wasteRate,
			BigDecimal coefficient) {

		/** Cost of one unit of the item: quantity x unit cost x (1 + waste); null when the unit cost is missing. */
		BigDecimal value() {
			if (unitCost == null) {
				return null;
			}
			BigDecimal waste = wasteRate == null ? BigDecimal.ZERO : wasteRate;
			return quantity.multiply(unitCost).multiply(BigDecimal.ONE.add(waste));
		}

		/** Its own coefficient, or that of the estimate for its type. */
		BigDecimal coefficient(Map<ComponentType, BigDecimal> coefficients) {
			return coefficient != null ? coefficient : coefficients.getOrDefault(type, BigDecimal.ONE);
		}

	}

	record Line(PriceMode mode, BigDecimal quantity, BigDecimal fixedUnitPrice, boolean option, List<Cost> costs) {
	}

	/**
	 * @param unitCost cost of one unit, null when a cost is missing or the item
	 * has none
	 * @param complete whether its amount is known (TEXT items always are: 0)
	 */
	record LineResult(BigDecimal unitCost, BigDecimal unitPrice, BigDecimal amount, boolean complete) {
	}

	/**
	 * @param totalCost cost of the items excluding options, null when one is
	 * unknown
	 */
	record Result(List<LineResult> lines, BigDecimal totalCost, BigDecimal totalHt, BigDecimal totalVat,
			BigDecimal totalTtc, BigDecimal optionsHt, int incompleteItems, BigDecimal baseHt,
			BigDecimal siteCostsHt) {
	}

	static Result compute(List<Line> lines, Map<ComponentType, BigDecimal> coefficients, BigDecimal vatRate) {
		return compute(lines, coefficients, vatRate, List.of());
	}

	/**
	 * The share of the site costs on each euro of the items: site costs / total
	 * of the items before them, 10 decimals; zero without site costs.
	 */
	static BigDecimal siteRate(BigDecimal siteCostsHt, BigDecimal baseHt) {
		return siteCostsHt.signum() > 0 && baseHt.signum() > 0
				? siteCostsHt.divide(baseHt, 10, RoundingMode.HALF_UP) : BigDecimal.ZERO;
	}

	/** An item that takes a share of the site costs: priced, with an amount, not an option. */
	private static boolean spread(Line line, LineResult result) {
		return !line.option() && line.mode() != PriceMode.TEXT && result.amount() != null;
	}

	/**
	 * The unit prices sent to the buyer, item by item: each with its share of
	 * the site costs, to the cent. The cents lost or gained by rounding prices
	 * bought in large quantities go on the largest item of quantity 1, so that
	 * the total is exactly the items plus the site costs, as typed.
	 */
	static List<BigDecimal> salePrices(List<Line> lines, List<LineResult> results, BigDecimal baseHt,
			BigDecimal siteCostsHt) {
		BigDecimal rate = siteRate(siteCostsHt, baseHt);
		List<BigDecimal> prices = new java.util.ArrayList<>();
		BigDecimal sold = BigDecimal.ZERO;
		int largest = -1;
		for (int i = 0; i < lines.size(); i++) {
			Line line = lines.get(i);
			LineResult result = results.get(i);
			if (!spread(line, result) || rate.signum() == 0) {
				prices.add(result.unitPrice());
				continue;
			}
			BigDecimal price = salePrice(result.unitPrice(), rate);
			prices.add(price);
			sold = sold.add(cents(price.multiply(line.quantity())));
			if (line.quantity().compareTo(BigDecimal.ONE) == 0
					&& (largest < 0 || price.compareTo(prices.get(largest)) > 0)) {
				largest = i;
			}
		}
		BigDecimal rounding = baseHt.add(siteCostsHt).subtract(sold);
		if (rate.signum() > 0 && largest >= 0 && rounding.signum() != 0
				&& prices.get(largest).add(rounding).signum() > 0) {
			prices.set(largest, prices.get(largest).add(rounding));
		}
		return prices;
	}

	/** The unit price sent to the buyer: the price of the item with its share of the site costs, to the cent. */
	static BigDecimal salePrice(BigDecimal unitPrice, BigDecimal siteRate) {
		return unitPrice == null || siteRate.signum() == 0 ? unitPrice
				: cents(unitPrice.multiply(BigDecimal.ONE.add(siteRate)));
	}

	/**
	 * With site costs, spread over the unit prices in proportion to each item
	 * (options excluded): the total excluding tax is then the sum of the items
	 * at the prices sent, unit price rounded to the cent x quantity, as the
	 * buyer's schedule adds them up.
	 */
	static Result compute(List<Line> lines, Map<ComponentType, BigDecimal> coefficients, BigDecimal vatRate,
			List<ExtraCost> siteCosts) {
		BigDecimal totalHt = BigDecimal.ZERO;
		BigDecimal optionsHt = BigDecimal.ZERO;
		BigDecimal totalCost = BigDecimal.ZERO;
		boolean costKnown = true;
		int incomplete = 0;
		List<LineResult> results = lines.stream().map(line -> line(line, coefficients)).toList();
		for (int i = 0; i < lines.size(); i++) {
			Line line = lines.get(i);
			LineResult result = results.get(i);
			if (!result.complete()) {
				incomplete++;
			}
			BigDecimal amount = result.amount() == null ? BigDecimal.ZERO : result.amount();
			if (line.option()) {
				optionsHt = optionsHt.add(amount);
				continue;
			}
			totalHt = totalHt.add(amount);
			if (line.mode() == PriceMode.FIXED && line.costs().isEmpty()) {
				costKnown = false;
			}
			else if (!line.costs().isEmpty() || line.mode() == PriceMode.COMPOSED) {
				if (result.unitCost() == null || line.quantity() == null) {
					costKnown = false;
				}
				else {
					totalCost = totalCost.add(result.unitCost().multiply(line.quantity()));
				}
			}
		}
		BigDecimal baseHt = cents(totalHt);
		BigDecimal siteCostsHt = cents(siteCosts.stream()
			.map(cost -> cost.on(baseHt))
			.reduce(BigDecimal.ZERO, BigDecimal::add));
		List<BigDecimal> prices = salePrices(lines, results, baseHt, siteCostsHt);
		BigDecimal sold = baseHt;
		if (siteCostsHt.signum() > 0) {
			sold = BigDecimal.ZERO;
			for (int i = 0; i < lines.size(); i++) {
				if (spread(lines.get(i), results.get(i))) {
					sold = sold.add(cents(prices.get(i).multiply(lines.get(i).quantity())));
				}
			}
		}
		BigDecimal vat = cents(sold.multiply(vatRate));
		return new Result(results, costKnown ? cents(totalCost) : null, sold, vat, sold.add(vat), cents(optionsHt),
				incomplete, baseHt, siteCostsHt);
	}

	static LineResult line(Line line, Map<ComponentType, BigDecimal> coefficients) {
		BigDecimal cost = BigDecimal.ZERO;
		BigDecimal sale = BigDecimal.ZERO;
		boolean costsKnown = !line.costs().isEmpty();
		for (Cost component : line.costs()) {
			BigDecimal value = component.value();
			if (value == null) {
				costsKnown = false;
				continue;
			}
			cost = cost.add(value);
			sale = sale.add(value.multiply(component.coefficient(coefficients)));
		}
		BigDecimal unitCost = costsKnown ? cost.setScale(COST_SCALE, RoundingMode.HALF_UP) : null;
		BigDecimal unitPrice = switch (line.mode()) {
			case COMPOSED -> costsKnown ? cents(sale) : null;
			case FIXED -> line.fixedUnitPrice();
			case TEXT -> null;
		};
		if (line.mode() == PriceMode.TEXT) {
			return new LineResult(unitCost, null, BigDecimal.ZERO.setScale(2), true);
		}
		BigDecimal amount = unitPrice == null || line.quantity() == null ? null
				: cents(unitPrice.multiply(line.quantity()));
		return new LineResult(unitCost, unitPrice, amount, amount != null);
	}

	/**
	 * What a cost is worth on the whole item, for our own reading of the job.
	 * @param quantity to buy or to work, waste included
	 * @param gain sale minus cost; null, as the sale, when the price of the item was typed and not made from its costs
	 */
	record Worth(BigDecimal quantity, BigDecimal cost, BigDecimal sale, BigDecimal gain) {
	}

	static Worth worth(Cost component, Line line, Map<ComponentType, BigDecimal> coefficients) {
		if (line.quantity() == null) {
			return new Worth(null, null, null, null);
		}
		BigDecimal waste = component.wasteRate() == null ? BigDecimal.ZERO : component.wasteRate();
		BigDecimal quantity = component.quantity().multiply(BigDecimal.ONE.add(waste)).multiply(line.quantity())
			.setScale(COST_SCALE, RoundingMode.HALF_UP);
		if (component.value() == null) {
			return new Worth(quantity, null, null, null);
		}
		BigDecimal value = component.value().multiply(line.quantity());
		BigDecimal cost = cents(value);
		BigDecimal sale = line.mode() == PriceMode.COMPOSED
				? cents(value.multiply(component.coefficient(coefficients))) : null;
		return new Worth(quantity, cost, sale, sale == null ? null : sale.subtract(cost));
	}

	/**
	 * An item as a costing reader reads it: the supplies (every cost but labour)
	 * and the labour, for one unit, then for the quantity. A value is null when
	 * the item has no such cost or one of them is missing.
	 */
	record Split(BigDecimal supplyUnitCost, BigDecimal supplyCoefficient, BigDecimal supplyAmount,
			BigDecimal laborHours, BigDecimal laborRate, BigDecimal laborCoefficient, BigDecimal laborAmount,
			BigDecimal laborUnitCost) {
	}

	/**
	 * For an item priced from its costs, the two amounts add up to its amount
	 * (unit price rounded to the cent x quantity): the labour takes the
	 * rounding, as the last column of a costing sheet.
	 */
	static Split split(Line line, Map<ComponentType, BigDecimal> coefficients) {
		Family supply = new Family();
		Family labor = new Family();
		for (Cost cost : line.costs()) {
			Family family = cost.type() == ComponentType.LABOR ? labor : supply;
			family.add(cost, coefficients);
		}
		BigDecimal quantity = line.quantity();
		BigDecimal hours = labor.present ? labor.hours.setScale(COST_SCALE, RoundingMode.HALF_UP) : null;
		BigDecimal rate = labor.known() && labor.hours.signum() > 0
				? labor.cost.divide(labor.hours, COST_SCALE, RoundingMode.HALF_UP) : null;
		BigDecimal supplyAmount = supply.amount(quantity);
		BigDecimal laborAmount = labor.amount(quantity);
		boolean allKnown = (supply.present || labor.present) && (!supply.present || supply.known())
				&& (!labor.present || labor.known());
		if (line.mode() == PriceMode.COMPOSED && quantity != null && allKnown) {
			BigDecimal amount = cents(cents(supply.sale.add(labor.sale)).multiply(quantity));
			if (labor.present) {
				laborAmount = supply.present ? amount.subtract(supplyAmount) : amount;
			}
			else {
				supplyAmount = amount;
			}
		}
		return new Split(supply.known() ? supply.cost.setScale(COST_SCALE, RoundingMode.HALF_UP) : null,
				supply.coefficient(), supplyAmount, hours, rate, labor.coefficient(), laborAmount,
				labor.known() ? labor.cost.setScale(COST_SCALE, RoundingMode.HALF_UP) : null);
	}

	/** The supplies or the labour of one unit of an item. */
	private static final class Family {

		boolean present;

		boolean missing;

		BigDecimal cost = BigDecimal.ZERO;

		BigDecimal sale = BigDecimal.ZERO;

		BigDecimal hours = BigDecimal.ZERO;

		void add(Cost component, Map<ComponentType, BigDecimal> coefficients) {
			present = true;
			BigDecimal waste = component.wasteRate() == null ? BigDecimal.ZERO : component.wasteRate();
			hours = hours.add(component.quantity().multiply(BigDecimal.ONE.add(waste)));
			BigDecimal value = component.value();
			if (value == null) {
				missing = true;
				return;
			}
			cost = cost.add(value);
			sale = sale.add(value.multiply(component.coefficient(coefficients)));
		}

		boolean known() {
			return present && !missing;
		}

		/** The sale over the cost: the coefficient of the family, whatever those of its costs. */
		BigDecimal coefficient() {
			return known() && cost.signum() > 0 ? sale.divide(cost, 5, RoundingMode.HALF_UP) : null;
		}

		BigDecimal amount(BigDecimal quantity) {
			return known() && quantity != null ? cents(sale.multiply(quantity)) : null;
		}

	}

	/**
	 * The coefficient that brings the gross margin of the detailed items to a
	 * target, set on the costs of the families chosen; the others keep theirs.
	 * The gross margin is (sale - cost) / sale. Only the items priced from
	 * their costs (COMPOSED, not options, every cost known) are counted.
	 * @param labor whether the labour gets the coefficient
	 * @param supplies whether the supplies (every cost but labour) get it
	 * @return the coefficient, 5 decimals
	 * @throws IllegalArgumentException when no cost of the families chosen is
	 * known, or the target cannot be reached with a positive coefficient
	 */
	static BigDecimal coefficientForMargin(List<Line> lines, Map<ComponentType, BigDecimal> coefficients,
			BigDecimal target, boolean supplies, boolean labor) {
		return coefficientForMargin(lines, coefficients, target, supplies, labor, BigDecimal.ZERO);
	}

	/**
	 * @param siteCosts site costs, sold at their cost: counted in the cost and in
	 * the sale, they lower the rate of the margin, not its amount
	 */
	static BigDecimal coefficientForMargin(List<Line> lines, Map<ComponentType, BigDecimal> coefficients,
			BigDecimal target, boolean supplies, boolean labor, BigDecimal siteCosts) {
		if (target.signum() < 0 || target.compareTo(BigDecimal.ONE) >= 0) {
			throw new IllegalArgumentException("La marge doit être comprise entre 0 et 100 %.");
		}
		BigDecimal totalCost = BigDecimal.ZERO;
		BigDecimal chosenCost = BigDecimal.ZERO;
		BigDecimal otherSale = BigDecimal.ZERO;
		for (Line line : lines) {
			if (line.option() || line.mode() != PriceMode.COMPOSED || line.quantity() == null
					|| line.costs().isEmpty() || line.costs().stream().anyMatch(cost -> cost.value() == null)) {
				continue;
			}
			for (Cost cost : line.costs()) {
				BigDecimal value = cost.value().multiply(line.quantity());
				totalCost = totalCost.add(value);
				boolean chosen = cost.type() == ComponentType.LABOR ? labor : supplies;
				if (chosen) {
					chosenCost = chosenCost.add(value);
				}
				else {
					otherSale = otherSale.add(value.multiply(cost.coefficient(coefficients)));
				}
			}
		}
		if (chosenCost.signum() <= 0) {
			throw new IllegalArgumentException("Aucun coût détaillé à ajuster : renseignez le détail des postes.");
		}
		totalCost = totalCost.add(siteCosts);
		otherSale = otherSale.add(siteCosts);
		BigDecimal sale = totalCost.divide(BigDecimal.ONE.subtract(target), 10, RoundingMode.HALF_UP);
		BigDecimal coefficient = sale.subtract(otherSale).divide(chosenCost, 5, RoundingMode.HALF_UP);
		if (coefficient.signum() <= 0) {
			throw new IllegalArgumentException("Marge impossible à atteindre en ne changeant que ce coefficient.");
		}
		return coefficient;
	}

	static BigDecimal cents(BigDecimal value) {
		return value.setScale(2, RoundingMode.HALF_UP);
	}

}
