package eu.gpefrance.tenders.analysis;

import java.time.Clock;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import eu.gpefrance.tenders.collect.ted.NutsDepartments;
import eu.gpefrance.tenders.tender.Tender;
import eu.gpefrance.tenders.tender.TenderRepository;

/**
 * Gives a tender the buyer, the deadline and the place its notice does not
 * say, once they are read in its consultation file: the lists, the sorts and
 * the reminders then know them as well as its page. Only reliable values,
 * checked in the documents or by a user. What a notice says is never changed;
 * for a tender added by hand, a value read in the file follows its correction.
 */
@Component
public class TenderFromDce {

	private static final Logger log = LoggerFactory.getLogger(TenderFromDce.class);

	/** « 13630 Eyragues »: the town, without what follows it. */
	private static final Pattern TOWN = Pattern.compile("\\b(\\d{5})\\s+(\\p{Lu}[\\p{L}'’ -]*\\p{L})");

	private final AnalysisRepository analyses;

	private final TenderRepository tenders;

	private final TransactionTemplate transaction;

	private final Clock clock;

	TenderFromDce(AnalysisRepository analyses, TenderRepository tenders, TransactionTemplate transaction, Clock clock) {
		this.analyses = analyses;
		this.tenders = tenders;
		this.transaction = transaction;
		this.clock = clock;
	}

	@EventListener
	@Order(0)
	public void onAnalysisDone(DceAnalysisDone done) {
		complete(done.tenderId(), null);
	}

	/** The analyses made before this was done, or while it failed. */
	@EventListener(ApplicationReadyEvent.class)
	public void completeAll() {
		analyses.tendersToComplete().forEach(id -> complete(id, null));
	}

	/** @param former a correction just replaced by a user, or null: the tender may still have it */
	public void complete(Long tenderId, String former) {
		try {
			transaction.executeWithoutResult(status -> tenders.findById(tenderId).ifPresent(tender -> complete(tender, former)));
		}
		catch (RuntimeException ex) {
			// The analysis stays done: tried again at the next start.
			log.warn("Tender {} not completed from its consultation file", tenderId, ex);
		}
	}

	private void complete(Tender tender, String former) {
		List<Analysis> done = analyses.findByTenderIdAndKindOrderByIdDesc(tender.getId(), AnalysisKind.DCE_SUMMARY)
			.stream()
			.filter(analysis -> analysis.getStatus() == AnalysisStatus.DONE)
			.toList();
		boolean manual = Tender.MANUAL_SOURCE.equals(tender.getSource());
		String buyer = pick(done, manual, former, "buyer", tender.getBuyer(), TenderFromDce::buyer);
		Instant deadline = pick(done, manual, former, ExtractionGrid.DEADLINE, tender.getDeadline(), this::deadline);
		String location = pick(done, manual, former, "location", tender.getLocation(), TenderFromDce::town);
		List<String> departments = pick(done, manual, former, "location",
				tender.getDepartments().isEmpty() ? null : tender.getDepartments(), TenderFromDce::departments);
		tender.completeFromDce(buyer, deadline, location, departments, clock.instant());
	}

	/** The value of the tender; the one of its latest analysis when it has none, or had one of an analysis. */
	private static <T> T pick(List<Analysis> done, boolean manual, String former, String key, T current,
			Function<String, T> read) {
		if (done.isEmpty() || (current != null && !manual)) {
			return current;
		}
		if (current != null && Stream
			.concat(Stream.of(Optional.ofNullable(former)),
					done.stream()
						.flatMap(analysis -> fields(analysis, key))
						.flatMap(field -> Stream.of(Optional.ofNullable(field.getValue()),
								Optional.ofNullable(field.getCorrectedValue()))))
			.flatMap(Optional::stream)
			.noneMatch(value -> current.equals(read.apply(value)))) {
			return current;
		}
		if (fields(done.getFirst(), key).anyMatch(field -> field.getDecision() == FieldDecision.REJECTED)) {
			return null;
		}
		return fields(done.getFirst(), key).filter(TenderFromDce::isReliable)
			.map(field -> field.getDecision() == FieldDecision.CORRECTED ? field.getCorrectedValue() : field.getValue())
			.filter(Objects::nonNull)
			.map(read)
			.filter(Objects::nonNull)
			.findFirst()
			.orElse(current);
	}

	private static Stream<ExtractedField> fields(Analysis analysis, String key) {
		return analysis.getFields().stream().filter(field -> key.equals(field.getFieldKey()));
	}

	private static boolean isReliable(ExtractedField field) {
		return field.getDecision() == null ? field.getState() == FieldState.VERIFIED
				: field.getDecision() != FieldDecision.REJECTED;
	}

	/** « Acheteur ; maître d'œuvre : … »: the buyer only. */
	static String buyer(String value) {
		String buyer = value.split("\\s*;\\s")[0].strip();
		return buyer.isEmpty() ? null : buyer;
	}

	/** Null without its time: a wrong hour is worse than none. */
	private Instant deadline(String value) {
		try {
			return LocalDateTime.parse(value.strip()).atZone(clock.getZone()).toInstant();
		}
		catch (DateTimeException ex) {
			return null;
		}
	}

	static String town(String value) {
		Matcher matcher = TOWN.matcher(value);
		return matcher.find() ? matcher.group(2) : null;
	}

	static List<String> departments(String value) {
		Matcher matcher = TOWN.matcher(value);
		String department = matcher.find() ? NutsDepartments.ofPostCode(matcher.group(1)) : null;
		return department == null ? null : List.of(department);
	}

}
