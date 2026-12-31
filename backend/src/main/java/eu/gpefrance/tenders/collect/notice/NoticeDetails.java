package eu.gpefrance.tenders.collect.notice;

import java.util.List;
import java.util.Map;

/**
 * What a notice says beyond the common format: read from the notice as
 * published each time it is shown, so that every tender has it, whenever it
 * was collected.
 * @param lotContents what each lot covers, by lot number
 */
public record NoticeDetails(List<Contact> contacts, Visit visit, List<Criteria> criteria, List<Fact> facts,
		Map<String, String> lotContents) {

	static final NoticeDetails NONE = new NoticeDetails(List.of(), null, List.of(), List.of(), Map.of());

	boolean isEmpty() {
		return equals(NONE);
	}

	/** @param role what to ask this contact */
	public record Contact(String role, String name, String person, String address, String phone, String email,
			String website) {
	}

	/** The sentences of the notice about the visit of the site. */
	public record Visit(boolean required, String text) {
	}

	/**
	 * How the offers are judged.
	 * @param lots the lots judged this way; empty for the whole consultation
	 * @param text the criteria written in one text rather than one by one
	 */
	public record Criteria(List<String> lots, List<Criterion> items, String text) {
	}

	/** @param weight as published, with its unit; null when not given */
	public record Criterion(String label, String detail, String weight) {
	}

	/** @param lots the lots concerned; empty for the whole consultation */
	public record Fact(String label, List<String> lots, String text) {
	}

}
