package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import eu.gpefrance.tenders.document.Spreadsheet;
import eu.gpefrance.tenders.document.Spreadsheet.Cell;
import eu.gpefrance.tenders.document.Spreadsheet.Row;
import eu.gpefrance.tenders.document.Spreadsheet.Sheet;

/**
 * A quote exported from Esabora (« Exporter un devis »): what each line costs
 * GPE and what it is sold. Recognised by its column titles, whatever the name
 * of the file. The client and the address it also holds are never read.
 */
record EsaboraQuote(String number, LocalDate date, List<Line> lines) {

	/** A line of work: the type of the export (« RL »); titles, blocks and totals have others. */
	private static final String WORK_LINE = "RL";

	private static final Pattern DATE = Pattern.compile("(\\d{1,2})/(\\d{1,2})/(\\d{4})|(\\d{4})-(\\d{2})-(\\d{2})");

	record Line(int row, String chapter, String designation, String unit, BigDecimal quantity, BigDecimal unitPrice,
			BigDecimal unitCost, BigDecimal hours, BigDecimal hourlyCost, BigDecimal supplyCoefficient,
			BigDecimal laborCoefficient) {
	}

	/** @return null when the file is not such a quote */
	static EsaboraQuote read(Spreadsheet file) {
		Sheet header = null;
		Sheet content = null;
		for (Sheet sheet : file.sheets()) {
			Map<String, Integer> titles = titles(sheet);
			if (titles.keySet().containsAll(List.of("numero", "coefficient materiel", "taux main d'oeuvre"))) {
				header = sheet;
			}
			else if (titles.keySet().containsAll(List.of("designation", "prix unitaire", "m.o. unit", "pv unit", "type"))) {
				content = sheet;
			}
		}
		if (header == null || content == null || header.rows().size() < 2) {
			return null;
		}
		Map<String, Integer> about = titles(header);
		Row values = header.rows().get(1);
		String number = text(values.cell(about.get("numero")));
		if (number == null) {
			return null;
		}
		return new EsaboraQuote(number, date(values, about), lines(content));
	}

	private static List<Line> lines(Sheet sheet) {
		Map<String, Integer> columns = titles(sheet);
		List<Line> lines = new ArrayList<>();
		String chapter = null;
		for (Row row : sheet.rows().subList(1, sheet.rows().size())) {
			String type = text(row.cell(columns.get("type")));
			String designation = text(row.cell(columns.get("designation")));
			if (type == null || designation == null) {
				continue;
			}
			if (!WORK_LINE.equals(type)) {
				if (type.length() == 1 && designation.length() <= 200 && !"T".equals(type)) {
					chapter = designation;
				}
				continue;
			}
			BigDecimal quantity = number(row, columns, "quantite");
			BigDecimal price = number(row, columns, "pv unit");
			BigDecimal cost = number(row, columns, "prix unitaire");
			BigDecimal hours = number(row, columns, "m.o. unit");
			if (quantity == null || quantity.signum() <= 0 || price == null || price.signum() <= 0) {
				continue;
			}
			lines.add(new Line(row.number(), chapter, designation, text(row.cell(columns.getOrDefault("unite", -1))),
					quantity, price, positive(cost), positive(hours), number(row, columns, "taux main d'oeuvre"),
					number(row, columns, "coefficient materiel"), number(row, columns, "coefficient main d'oeuvre")));
		}
		return lines;
	}

	private static Map<String, Integer> titles(Sheet sheet) {
		Map<String, Integer> titles = new HashMap<>();
		if (!sheet.rows().isEmpty()) {
			for (Cell cell : sheet.rows().getFirst().cells()) {
				if (cell.text() != null) {
					// « M.O. unit. » and « PV unit. » : the last full stop is not always there.
					titles.putIfAbsent(java.text.Normalizer.normalize(cell.text(), java.text.Normalizer.Form.NFD)
						.replaceAll("\\p{M}", "")
						.toLowerCase(java.util.Locale.ROOT)
						.replace("œ", "oe")
						.replace('’', '\'')
						.strip()
						.replaceAll("\\.$", ""), cell.column());
				}
			}
		}
		return titles;
	}

	private static LocalDate date(Row values, Map<String, Integer> titles) {
		Cell cell = values.cell(titles.getOrDefault("date creation", -1));
		if (cell == null) {
			return null;
		}
		if (cell.number() != null) {
			// The number of days of a spreadsheet.
			int days = cell.number().intValue();
			return days > 30000 && days < 80000 ? LocalDate.of(1899, 12, 30).plusDays(days) : null;
		}
		Matcher found = DATE.matcher(cell.text() == null ? "" : cell.text());
		if (!found.find()) {
			return null;
		}
		try {
			return found.group(1) != null ? LocalDate.parse(found.group(), DateTimeFormatter.ofPattern("d/M/uuuu"))
					: LocalDate.parse(found.group());
		}
		catch (DateTimeParseException ex) {
			return null;
		}
	}

	private static BigDecimal number(Row row, Map<String, Integer> columns, String title) {
		Cell cell = row.cell(columns.getOrDefault(title, -1));
		return cell == null ? null : cell.numeric();
	}

	private static BigDecimal positive(BigDecimal value) {
		return value == null || value.signum() < 0 ? BigDecimal.ZERO : value;
	}

	private static String text(Cell cell) {
		if (cell == null) {
			return null;
		}
		String text = cell.text() != null ? cell.text() : cell.number() == null ? null : cell.number().toPlainString();
		text = text == null ? null : text.replaceAll("[\\s\\u200b\\u00a0]+", " ").strip();
		return text == null || text.isEmpty() ? null : text;
	}

}
