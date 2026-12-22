package eu.gpefrance.tenders.tender;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

class AwardDuplicateTests {

	private static AwardService.AwardResponse award(String winner, String amount, LocalDate date, TenderAward.Source source) {
		return new AwardService.AwardResponse(1L, null, "Objet", "Acheteur", null, null, null, MarketType.WORKS, List.of(),
				null, null, winner, null, new BigDecimal(amount), date, null, source, false);
	}

	@Test
	void hidesTheContractOfAResultAlreadyShown() {
		var notice = List.of(award("SAS OCEAN", "1200000", LocalDate.of(2026, 12, 1), TenderAward.Source.NOTICE));
		assertThat(AwardService.alreadyShown(
				award("OCEAN", "1200000.00", LocalDate.of(2026, 12, 20), TenderAward.Source.DECP), notice)).isTrue();
		// Same round amount, another winner: two contracts.
		assertThat(AwardService.alreadyShown(
				award("MD ELEC", "1200000", LocalDate.of(2026, 12, 20), TenderAward.Source.DECP), notice)).isFalse();
		// Winner not named yet: kept.
		assertThat(AwardService.alreadyShown(
				award("Entreprise 12345678900011", "1200000", LocalDate.of(2026, 12, 20), TenderAward.Source.DECP),
				notice)).isFalse();
	}

}
