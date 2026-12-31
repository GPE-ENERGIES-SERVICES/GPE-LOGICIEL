package eu.gpefrance.tenders.document;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import eu.gpefrance.tenders.document.OurLots.Trade;

/** The ways the files of buyers name their lots. */
class OurLotsTests {

	@ParameterizedTest
	@CsvSource({ "CCTP LOT 10 PV-03.2026.pdf,10", "DPGF_Lot 9-07-26.xlsx,9", "CCTP LOT12-ESPACES VERTS.pdf,12",
			"CCTP lot n°08.pdf,8", "CCTP_LOT09ELEC.pdf,9", "Lot 1A - CCTP.pdf,1", "2026-L09_DPGF.xlsx,9",
			"dce.zip/LOT 09 ELEC/CCTP.pdf,9", "dce/lot 3/lot 3 - DPGF.xlsx,3", "CCAP Lots 1 à 12.pdf,",
			"Lot 9/CCAP tous lots.pdf,", "CCTP lot 9 et 10.pdf,", "CCTP lot 2 - lot 4.pdf,", "Pilote 12.pdf,", "RC.pdf," })
	void readsTheLotOfAFile(String fileName, Integer lot) {
		assertThat(OurLots.lotOf(fileName)).isEqualTo(lot);
	}

	@ParameterizedTest
	@CsvSource({ "Electricité CFO/CFA,OURS", "ELECTRICITE - ALARME SSI,OURS", "Bornes de recharge,OURS",
			"Electricité - VMC,OURS", "CCTP lot 09 elec,OURS", "Gros œuvre,OTHER", "Menuiseries extérieures,OTHER",
			"Revêtement de sol,OTHER", "Secteur Nord,UNKNOWN", "Stores zips solaires,UNKNOWN", ",UNKNOWN" })
	void readsATrade(String title, Trade trade) {
		assertThat(OurLots.trade(title)).isEqualTo(trade);
	}

	@Test
	void takesTheNumberOfTheTitleWhenTheNoticeCountsOtherwise() {
		OurLots lots = OurLots.of(List.of(new Object[] { "1", "Lot n°10 : CVC - Plomberie" },
				new Object[] { "2", "Lot n°11 : Electricité CFO CFA" }, new Object[] { "3", "04 : Peinture" }), List.of(),
				List.of(), List.of());

		assertThat(lots.tradeOf("CCTP lot 11.pdf", PieceType.CCTP)).isEqualTo(Trade.OURS);
		assertThat(lots.noticeNumber("CCTP lot 11.pdf")).isEqualTo("2");
		assertThat(lots.tradeOf("CCTP lot 10.pdf", PieceType.CCTP)).isEqualTo(Trade.OTHER);
		assertThat(lots.reason("CCTP lot 10.pdf")).isEqualTo("Lot 10 (CVC - Plomberie) : pas dans vos métiers");
		assertThat(lots.tradeOf("DPGF lot 4.xlsx", PieceType.DPGF)).isEqualTo(Trade.OTHER);
		// A number of the notice only: in doubt, kept.
		assertThat(lots.tradeOf("CCTP lot 2.pdf", PieceType.CCTP)).isEqualTo(Trade.UNKNOWN);
	}

	@Test
	void readsTheLotsOfTheFilesOrOfTheRulesWithoutNotice() {
		List<String> files = List.of("CCTP LOT 04 PEINTURE.pdf", "CCTP LOT 09 ELEC.pdf", "DPGF lot 4.xlsx", "DPGF lot 5.xlsx",
				"CCTP Menuiseries.pdf");
		OurLots byFiles = OurLots.of(List.of(), files, files, List.of());
		assertThat(files).extracting(file -> byFiles.tradeOf(file, PieceType.CCTP))
			.containsExactly(Trade.OTHER, Trade.OURS, Trade.OTHER, Trade.UNKNOWN, Trade.OTHER);

		OurLots byRules = OurLots.of(List.of(), List.of("DPGF lot 1.xlsx", "DPGF lot 2.xlsx"), List.of(),
				List.of("Le marché est alloti :\n  Lot n° 1 : Gros œuvre\n  Lot n° 2 : Courants forts\n"));
		assertThat(byRules.tradeOf("DPGF lot 1.xlsx", PieceType.DPGF)).isEqualTo(Trade.OTHER);
		assertThat(byRules.tradeOf("DPGF lot 2.xlsx", PieceType.DPGF)).isEqualTo(Trade.OURS);
	}

	@Test
	void leavesNothingOutInDoubt() {
		// Lots by area, no lot of ours, or one contract for all its trades.
		OurLots areas = OurLots.of(List.of(new Object[] { "1", "Eclairage public nord" }, new Object[] { "2", "Secteur sud" }),
				List.of(), List.of(), List.of());
		OurLots none = OurLots.of(List.of(new Object[] { "1", "Peinture" }, new Object[] { "2", "Gros œuvre" }), List.of(),
				List.of(), List.of());
		List<String> files = List.of("CCTP Couverture.pdf", "CCTP Photovoltaïque.pdf");
		OurLots single = OurLots.of(List.of(), files, files, List.of());

		assertThat(areas.tradeOf("CCTP lot 2.pdf", PieceType.CCTP)).isEqualTo(Trade.UNKNOWN);
		assertThat(none.tradeOf("CCTP lot 1.pdf", PieceType.CCTP)).isEqualTo(Trade.UNKNOWN);
		assertThat(single.tradeOf("CCTP Couverture.pdf", PieceType.CCTP)).isEqualTo(Trade.UNKNOWN);
	}

}
