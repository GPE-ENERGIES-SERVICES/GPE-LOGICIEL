package eu.gpefrance.tenders.contract;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;

import tools.jackson.databind.JsonNode;

/**
 * One contract of the DECP export, as read. « CDL » in the dataset means a
 * value not given, read as null.
 * @param department code of the department of execution, from a department,
 * postal or municipality code; null for a region, a country…
 */
record DecpContract(String decpId, String buyerSiret, String winnerId, String object, String cpvCode,
		BigDecimal amount, LocalDate notifiedOn, String department, String procedure, Integer offersReceived) {

	/** @return null for a row without identifier, buyer, object or notification date */
	static DecpContract from(JsonNode row) {
		String id = text(row.get("id"));
		String buyer = text(row.get("acheteur_id"));
		String object = text(row.get("objet"));
		LocalDate notified = date(text(row.get("datenotification")));
		if (id == null || buyer == null || object == null || notified == null) {
			return null;
		}
		String cpv = text(row.get("codecpv"));
		return new DecpContract(id, buyer, text(row.get("titulaire_id_1")), object,
				cpv == null ? null : cpv.replaceFirst("-\\d$", ""), number(row.get("montant")), notified,
				department(text(row.get("lieuexecution_code")), text(row.get("lieuexecution_typecode"))),
				text(row.get("procedure")), integer(text(row.get("offresrecues"))));
	}

	/** SIREN of the winner, null when it is not identified by a SIRET. */
	String winnerSiren() {
		return winnerId != null && winnerId.matches("\\d{14}") ? winnerId.substring(0, 9) : null;
	}

	String buyerSiren() {
		return buyerSiret.matches("\\d{14}|\\d{9}") ? buyerSiret.substring(0, 9) : null;
	}

	static String department(String code, String type) {
		if (code == null || type == null) {
			return null;
		}
		String lower = type.toLowerCase();
		if (lower.contains("département")) {
			return code.length() <= 3 ? code : null;
		}
		if ((lower.contains("postal") || lower.contains("commune")) && code.matches("\\d[\\dAB]\\d{3}")) {
			return code.startsWith("97") ? code.substring(0, 3) : code.substring(0, 2);
		}
		return null;
	}

	private static String text(JsonNode node) {
		if (node == null || node.isNull()) {
			return null;
		}
		String text = node.asString().strip();
		return text.isEmpty() || "CDL".equals(text) ? null : text;
	}

	private static BigDecimal number(JsonNode node) {
		String text = text(node);
		try {
			return text == null ? null : new BigDecimal(text);
		}
		catch (NumberFormatException ex) {
			return null;
		}
	}

	private static Integer integer(String text) {
		try {
			return text == null ? null : Integer.valueOf(text);
		}
		catch (NumberFormatException ex) {
			return null;
		}
	}

	private static LocalDate date(String text) {
		try {
			return text == null ? null : LocalDate.parse(text);
		}
		catch (DateTimeParseException ex) {
			return null;
		}
	}

}
