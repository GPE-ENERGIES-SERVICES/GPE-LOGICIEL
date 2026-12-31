package eu.gpefrance.tenders.estimate;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.document.Spreadsheet;
import eu.gpefrance.tenders.document.Spreadsheet.Cell;
import eu.gpefrance.tenders.document.Spreadsheet.CellType;
import eu.gpefrance.tenders.document.Spreadsheet.Row;
import eu.gpefrance.tenders.document.Spreadsheet.Sheet;

class DpgfMissingPriceTests {

	/** As the frame of Istres: nothing written above the columns of the prices. */
	@Test
	void namesTheCellsWhereTheTitleOfTheUnitPriceIsMissing() {
		Sheet sheet = new Sheet("Table 1", List.of(
				new Row(9, List.of(text("A9", 0, "N°"), text("B9", 1, "Désignation"), text("C9", 2, "U"),
						text("D9", 3, "Quant."))),
				new Row(16, List.of(text("B16", 1, "Armoire"), text("C16", 2, "U"), number("D16", 3))),
				new Row(21, List.of(text("B21", 1, "Sous total"), number("G21", 6), text("H21", 7, "€")))), false);

		assertThat(DpgfFillService.missingPrice(new Spreadsheet(List.of(sheet), List.of()), "Table 1"))
			.isEqualTo("Feuille « Table 1 », ligne 9 : il manque le titre de la colonne du prix unitaire. "
					+ "Cases sans titre : E9, F9, G9. "
					+ "Titres lus : A9 « N° », B9 « Désignation », C9 « U », D9 « Quant. ».");
	}

	private static Cell text(String ref, int column, String text) {
		return new Cell(ref, column, CellType.TEXT, text, null, null, false);
	}

	private static Cell number(String ref, int column) {
		return new Cell(ref, column, CellType.NUMBER, null, BigDecimal.ONE, null, false);
	}

}
