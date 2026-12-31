package eu.gpefrance.tenders.estimate;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.estimate.EstimateCalculator.Cost;
import eu.gpefrance.tenders.estimate.EstimateCalculator.Line;
import eu.gpefrance.tenders.estimate.EstimateCalculator.LineResult;
import eu.gpefrance.tenders.estimate.EstimateCalculator.Result;

/**
 * The figures of an estimate, computed by hand for each case.
 */
class EstimateCalculatorTests {

	private static final Map<ComponentType, BigDecimal> K = Map.of(ComponentType.SUPPLY, d("1.30"),
			ComponentType.LABOR, d("1.50"));

	private static final BigDecimal VAT = d("0.20");

	/** Prise 16 A : 1 u à 3,20 € et 0,25 h à 45 €. */
	private static final List<Cost> SOCKET = List.of(new Cost(ComponentType.SUPPLY, d("1"), d("3.20"), null, null),
			new Cost(ComponentType.LABOR, d("0.25"), d("45"), null, null));

	@Test
	void composesTheUnitPriceFromTheCostsAndTheCoefficients() {
		LineResult line = EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET), K);

		// cost 3.20 + 11.25; sale 4.16 + 16.875 = 21.035, half up
		assertThat(line.unitCost()).isEqualByComparingTo("14.45");
		assertThat(line.unitPrice()).isEqualTo(d("21.04"));
		assertThat(line.amount()).isEqualTo(d("883.68"));
		assertThat(line.complete()).isTrue();
	}

	@Test
	void splitsAnItemIntoSuppliesAndLabour() {
		EstimateCalculator.Split split = EstimateCalculator
			.split(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET), K);

		assertThat(split.supplyUnitCost()).isEqualByComparingTo("3.20");
		assertThat(split.supplyCoefficient()).isEqualByComparingTo("1.30");
		// 4.16 x 42
		assertThat(split.supplyAmount()).isEqualTo(d("174.72"));
		assertThat(split.laborHours()).isEqualByComparingTo("0.25");
		assertThat(split.laborRate()).isEqualByComparingTo("45");
		assertThat(split.laborCoefficient()).isEqualByComparingTo("1.50");
		assertThat(split.laborUnitCost()).isEqualByComparingTo("11.25");
		// the line is 21.04 x 42 = 883.68: the labour takes the rounding, 883.68 - 174.72 (not 16.875 x 42 = 708.75)
		assertThat(split.laborAmount()).isEqualTo(d("708.96"));
		assertThat(split.supplyAmount().add(split.laborAmount()))
			.isEqualTo(EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET), K).amount());
	}

	@Test
	void anItemOfOneFamilyHasItsAmountInThatColumn() {
		// 120 ml at 4.5124 x 1.30 = 5.86612: the line is 5.87 x 120 = 704.40, not 5.86612 x 120 = 703.93
		EstimateCalculator.Split split = EstimateCalculator.split(new Line(PriceMode.COMPOSED, d("120"), null, false,
				List.of(new Cost(ComponentType.SUPPLY, d("1"), d("4.5124"), null, null))), K);

		assertThat(split.supplyAmount()).isEqualTo(d("704.40"));
		assertThat(split.laborAmount()).isNull();
	}

	@Test
	void anItemWithoutLabourHasNoLabourFigures() {
		EstimateCalculator.Split split = EstimateCalculator.split(new Line(PriceMode.COMPOSED, d("1"), null, false,
				List.of(new Cost(ComponentType.SUPPLY, d("1"), null, null, null))), K);

		assertThat(split.supplyUnitCost()).isNull();
		assertThat(split.supplyAmount()).isNull();
		assertThat(split.laborHours()).isNull();
		assertThat(split.laborAmount()).isNull();
	}

	@Test
	void findsTheCoefficientOfAGrossMargin() {
		List<Line> lines = List.of(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET),
				new Line(PriceMode.FIXED, d("1"), d("1000"), false, List.of()));

		// cost 606.90 ; 25 % of margin: sale 809.20 = 606.90 x 1.33333
		assertThat(EstimateCalculator.coefficientForMargin(lines, K, d("0.25"), true, true)).isEqualTo(d("1.33333"));
		// supplies only: labour sells 472.50 x 1.5 = 708.75 ; (809.20 - 708.75) / 134.40
		assertThat(EstimateCalculator.coefficientForMargin(lines, K, d("0.25"), true, false)).isEqualTo(d("0.74740"));
	}

	@Test
	void aMarginWithoutDetailedCostIsRefused() {
		List<Line> lines = List.of(new Line(PriceMode.FIXED, d("1"), d("1000"), false, List.of()));

		org.assertj.core.api.Assertions
			.assertThatThrownBy(() -> EstimateCalculator.coefficientForMargin(lines, K, d("0.2"), true, true))
			.isInstanceOf(IllegalArgumentException.class);
	}

	@Test
	void appliesTheWasteAndTheCoefficientOfAComponent() {
		// 0.8333 x 1.05 = 0.874965 ; x 1.10 = 0.9624615
		LineResult line = EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("100"), null, false,
				List.of(new Cost(ComponentType.SUPPLY, d("1"), d("0.8333"), d("0.05"), d("1.10")))), K);

		assertThat(line.unitCost()).isEqualTo(d("0.8750"));
		assertThat(line.unitPrice()).isEqualTo(d("0.96"));
		assertThat(line.amount()).isEqualTo(d("96.00"));
	}

	@Test
	void aTypeWithoutCoefficientSellsAtCost() {
		LineResult line = EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("1"), null, false,
				List.of(new Cost(ComponentType.RENTAL, d("2"), d("80"), null, null))), K);

		assertThat(line.unitPrice()).isEqualTo(d("160.00"));
	}

	@Test
	void leavesAnItemWithoutPriceWhenACostIsMissing() {
		LineResult missing = EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("3"), null, false,
				List.of(SOCKET.get(0), new Cost(ComponentType.LABOR, d("1"), null, null, null))), K);
		LineResult empty = EstimateCalculator.line(new Line(PriceMode.COMPOSED, d("3"), null, false, List.of()), K);

		assertThat(missing.unitCost()).isNull();
		assertThat(missing.unitPrice()).isNull();
		assertThat(missing.amount()).isNull();
		assertThat(missing.complete()).isFalse();
		assertThat(empty.unitPrice()).isNull();
		assertThat(empty.complete()).isFalse();
	}

	@Test
	void aScheduleOfUnitPricesHasPricesWithoutAmounts() {
		LineResult line = EstimateCalculator.line(new Line(PriceMode.COMPOSED, null, null, false, SOCKET), K);

		assertThat(line.unitPrice()).isEqualTo(d("21.04"));
		assertThat(line.amount()).isNull();
		assertThat(line.complete()).isFalse();
	}

	@Test
	void aCostOfATypedPriceHasNoSaleOfItsOwn() {
		Cost cable = new Cost(ComponentType.SUPPLY, d("2"), d("10"), d("0.10"), null);

		EstimateCalculator.Worth worth = EstimateCalculator.worth(cable,
				new Line(PriceMode.FIXED, d("5"), d("90"), false, List.of(cable)), K);
		assertThat(worth.quantity()).isEqualByComparingTo("11");
		assertThat(worth.cost()).isEqualTo(d("110.00"));
		assertThat(worth.sale()).isNull();
		assertThat(worth.gain()).isNull();
	}

	@Test
	void keepsAFixedPriceAndItsCostForTheMargin() {
		LineResult line = EstimateCalculator.line(new Line(PriceMode.FIXED, d("2"), d("1500.00"), false, SOCKET), K);

		assertThat(line.unitPrice()).isEqualTo(d("1500.00"));
		assertThat(line.unitCost()).isEqualByComparingTo("14.45");
		assertThat(line.amount()).isEqualTo(d("3000.00"));
	}

	@Test
	void aPriceWrittenAsWordsIsWorthZero() {
		LineResult line = EstimateCalculator.line(new Line(PriceMode.TEXT, d("1"), null, false, List.of()), K);

		assertThat(line.unitPrice()).isNull();
		assertThat(line.amount()).isEqualTo(d("0.00"));
		assertThat(line.complete()).isTrue();
	}

	@Test
	void totalsWithVatOnTheTotalAndOptionsApart() {
		Result result = EstimateCalculator.compute(List.of(
				new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET),
				new Line(PriceMode.COMPOSED, d("1"), null, false,
						List.of(new Cost(ComponentType.SUPPLY, d("1"), d("0.10"), null, d("1.0417")))),
				new Line(PriceMode.TEXT, d("1"), null, false, List.of()),
				new Line(PriceMode.COMPOSED, d("10"), null, true, SOCKET)), K, VAT);

		// 883.68 + 0.10 (0.10417 rounded); options 210.40 kept apart
		assertThat(result.totalHt()).isEqualTo(d("883.78"));
		assertThat(result.optionsHt()).isEqualTo(d("210.40"));
		// 176.756 half up, on the total: not the sum of rounded line taxes
		assertThat(result.totalVat()).isEqualTo(d("176.76"));
		assertThat(result.totalTtc()).isEqualTo(d("1060.54"));
		// 14.45 x 42 + 0.10, options excluded
		assertThat(result.totalCost()).isEqualTo(d("607.00"));
		assertThat(result.incompleteItems()).isZero();
	}

	@Test
	void theTotalCostIsUnknownWhenAFixedPriceHasNoCost() {
		Result result = EstimateCalculator.compute(List.of(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET),
				new Line(PriceMode.FIXED, d("1"), d("500"), false, List.of())), K, VAT);

		assertThat(result.totalHt()).isEqualTo(d("1383.68"));
		assertThat(result.totalCost()).isNull();
	}

	@Test
	void countsTheIncompleteItemsAndLeavesThemOutOfTheTotal() {
		Result result = EstimateCalculator.compute(List.of(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET),
				new Line(PriceMode.COMPOSED, d("5"), null, false, List.of()),
				new Line(PriceMode.COMPOSED, null, null, true, SOCKET)), K, VAT);

		assertThat(result.totalHt()).isEqualTo(d("883.68"));
		assertThat(result.incompleteItems()).isEqualTo(2);
		assertThat(result.totalCost()).isNull();
	}

	@Test
	void spreadsTheSiteCostsOverTheUnitPrices() {
		List<Line> lines = List.of(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET),
				new Line(PriceMode.FIXED, d("1"), d("1000"), false, List.of()),
				new Line(PriceMode.FIXED, d("1"), d("500"), true, List.of()));
		Result result = EstimateCalculator.compute(lines, K, VAT,
				List.of(new ExtraCost(ExtraCost.Kind.SITE, "nacelle", "Nacelle", ExtraCost.Mode.AMOUNT, d("100"))));

		// before: 883.68 + 1000 ; 100 / 1883.68 = 5.30876 % on each price, the option left out
		assertThat(result.baseHt()).isEqualTo(d("1883.68"));
		assertThat(result.siteCostsHt()).isEqualTo(d("100.00"));
		BigDecimal rate = EstimateCalculator.siteRate(result.siteCostsHt(), result.baseHt());
		assertThat(EstimateCalculator.salePrice(d("21.04"), rate)).isEqualTo(d("22.16"));
		assertThat(EstimateCalculator.salePrice(d("1000"), rate)).isEqualTo(d("1053.09"));
		// 22.16 x 42 + 1053.09 = 1983.81: the 0.13 of rounding goes on the item of quantity 1
		List<BigDecimal> prices = EstimateCalculator.salePrices(lines, result.lines(), result.baseHt(),
				result.siteCostsHt());
		assertThat(prices.get(0)).isEqualTo(d("22.16"));
		assertThat(prices.get(1)).isEqualTo(d("1052.96"));
		// the option keeps its price
		assertThat(prices.get(2)).isEqualTo(d("500"));
		// what the buyer adds up is exactly the items and the site costs: 1883.68 + 100
		assertThat(result.totalHt()).isEqualTo(d("1983.68"));
		assertThat(result.totalVat()).isEqualTo(d("396.74"));
		assertThat(result.optionsHt()).isEqualTo(d("500.00"));
		// the items keep their own price
		assertThat(result.lines().get(0).unitPrice()).isEqualTo(d("21.04"));
	}

	@Test
	void aSiteCostInPercentIsTakenOnTheTotalBeforeIt() {
		Result result = EstimateCalculator.compute(List.of(new Line(PriceMode.FIXED, d("1"), d("1883.68"), false, List.of())),
				K, VAT, List.of(new ExtraCost(ExtraCost.Kind.SITE, null, "Installation", ExtraCost.Mode.PERCENT, d("0.05"))));

		// 5 % of 1883.68 = 94.184
		assertThat(result.siteCostsHt()).isEqualTo(d("94.18"));
		assertThat(result.totalHt()).isEqualTo(d("1977.86"));
	}

	@Test
	void theMarginCountsTheSiteCostsSoldAtCost() {
		List<Line> lines = List.of(new Line(PriceMode.COMPOSED, d("42"), null, false, SOCKET));

		// cost 606.90 + 100 ; 25 %: sale 942.5333, of which 100 of site costs: (942.5333 - 100) / 606.90
		assertThat(EstimateCalculator.coefficientForMargin(lines, K, d("0.25"), true, true, d("100")))
			.isEqualTo(d("1.38826"));
	}

	@Test
	void anEmptyEstimateIsWorthZero() {
		Result result = EstimateCalculator.compute(List.of(), K, VAT);

		assertThat(result.totalHt()).isEqualTo(d("0.00"));
		assertThat(result.totalTtc()).isEqualTo(d("0.00"));
		assertThat(result.totalCost()).isEqualTo(d("0.00"));
	}

	private static BigDecimal d(String value) {
		return new BigDecimal(value);
	}

}
