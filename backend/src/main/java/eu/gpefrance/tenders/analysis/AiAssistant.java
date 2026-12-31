package eu.gpefrance.tenders.analysis;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;

/**
 * One call to the AI for another part of the application (the assistance to
 * the estimates), with the same safeguards as the analyses: the gate first
 * (enabled, provider and key, transmission allowed, monthly ceiling), the
 * tokens counted in the same ceiling, the errors of the provider cleaned. The
 * provider stays hidden here: the caller gives instructions and text, and
 * gets the raw answer, which it must check.
 */
@Component
public class AiAssistant {

	private static final Logger log = LoggerFactory.getLogger(AiAssistant.class);

	private final AnalysisGate gate;

	private final AnalysisProperties properties;

	private final JdbcTemplate jdbc;

	private final Clock clock;

	private final AiLedger ledger;

	private final UserAiBudget people;

	public AiAssistant(AnalysisGate gate, AnalysisProperties properties, JdbcTemplate jdbc, Clock clock,
			AiLedger ledger, UserAiBudget people) {
		this.people = people;
		this.ledger = ledger;
		this.gate = gate;
		this.properties = properties;
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/**
	 * @param available whether a call may be made now
	 * @param message why not, for the interface
	 */
	public record Availability(boolean available, String message) {
	}

	public Availability availability() {
		AnalysisGate.Status status = gate.status();
		return new Availability(status.ready(), status.message());
	}

	/** The same, for work that goes on without the AI once this person reached his own ceiling. */
	public Availability availability(String user) {
		Availability everyone = availability();
		return !everyone.available() ? everyone
				: people.refusal(people.account(user), 0, 0)
					.map(message -> new Availability(false, message))
					.orElse(everyone);
	}

	/**
	 * @param model the model that answered
	 */
	public record Answer(String text, String model) {
	}

	/**
	 * @param kind what the call is for, recorded with its tokens
	 * @param tenderId the tender the call works for, null when it works for none
	 * @throws ErrorResponseException 409 when the AI may not be called, 502 when
	 * the provider failed
	 */
	public Answer ask(String kind, String promptVersion, String instructions, String content, String outputSchema,
			int maxOutputTokens, String user, Long tenderId) {
		// The model thinks before answering: a memoir or a form read with its DCE can take minutes.
		return ask(kind, promptVersion, instructions, content, outputSchema, maxOutputTokens, user, tenderId,
				properties.requestTimeout());
	}

	/** @param timeout how long to wait for a long answer, at most the analysis timeout */
	public Answer ask(String kind, String promptVersion, String instructions, String content, String outputSchema,
			int maxOutputTokens, String user, Long tenderId, Duration timeout) {
		ExtractionClient client = gate.readyClient()
			.orElseThrow(() -> problem(HttpStatus.CONFLICT, gate.status().message()));
		if (!gate.fitsBudget(instructions.length() + content.length())) {
			throw problem(HttpStatus.CONFLICT, "Le plafond mensuel de dépense de l'IA ne permet pas cette demande.");
		}
		people.refusal(people.account(user), instructions.length() + content.length(), maxOutputTokens)
			.ifPresent(message -> {
				throw problem(HttpStatus.CONFLICT, message);
			});
		if (ledger.alreadyRunning()) {
			throw problem(HttpStatus.CONFLICT, "L'IA travaille déjà sur cette demande : attendez sa réponse.");
		}
		ExtractionRequest request = new ExtractionRequest(kind, promptVersion, instructions, content, outputSchema,
				maxOutputTokens, 0, min(properties.requestTimeout(), timeout));
		long call = ledger.start(kind, client.model(), tenderId, user);
		try {
			ExtractionClient.ModelAnswer answer = client.complete(request);
			ledger.done(call, answer);
			return new Answer(answer.text(), client.model());
		}
		catch (ProviderException ex) {
			ledger.failed(call, ex.kind().name(), ex.usage());
			log.warn("AI call {} failed: {} {}", kind, ex.kind(), SecretRedactor.redact(ex.getMessage()));
			throw problem(HttpStatus.BAD_GATEWAY, ex.kind().label() + (ex.kind().retryable() ? ". Réessayez dans quelques minutes." : "."));
		}
		catch (RuntimeException ex) {
			ledger.failed(call, "UNEXPECTED", null);
			throw ex;
		}
	}

	/**
	 * The calls of a kind made by a user since a moment, and how long such a
	 * call usually takes: the progress and the cost shown beside what he asked.
	 * @param typicalSeconds the middle duration of the last 20 calls of the kind, null before any
	 * @param cost in US dollars, null when the prices are not set
	 * @param typicalCost the middle cost of the last 20 calls of the kind, shown before the user asks; null before any
	 * @param monthCost what the calls of the kind cost since the start of the month, all users; null when not priced
	 */
	public record CallSummary(Long typicalSeconds, int calls, long inputTokens, long outputTokens, BigDecimal cost,
			Long seconds, BigDecimal typicalCost, BigDecimal monthCost) {
	}

	public CallSummary summary(String kind, Instant since, String user) {
		List<Long> durations = jdbc.queryForList("""
				SELECT duration_ms FROM ai_call WHERE kind = ? AND duration_ms IS NOT NULL ORDER BY id DESC LIMIT 20""",
				Long.class, kind).stream().sorted().toList();
		Long typical = durations.isEmpty() ? null : Math.round(durations.get(durations.size() / 2) / 1000.0);
		List<BigDecimal> costs = jdbc.queryForList("""
				SELECT cost FROM ai_call WHERE kind = ? AND status = 'DONE' AND cost IS NOT NULL ORDER BY id DESC LIMIT 20""",
				BigDecimal.class, kind).stream().sorted().toList();
		BigDecimal typicalCost = costs.isEmpty() ? null : costs.get(costs.size() / 2);
		BigDecimal monthCost = jdbc.queryForObject("""
				SELECT sum(cost) FROM ai_call WHERE kind = ? AND created_at >= date_trunc('month', now())""", BigDecimal.class,
				kind);
		if (since == null) {
			return new CallSummary(typical, 0, 0, 0, null, null, typicalCost, monthCost);
		}
		return jdbc.queryForObject("""
				SELECT count(*) AS calls, coalesce(sum(input_tokens), 0) AS input, coalesce(sum(output_tokens), 0) AS output,
				       sum(duration_ms) AS duration, sum(cost) AS cost
				FROM ai_call WHERE kind = ? AND created_by = ? AND created_at >= ?""",
				(row, n) -> {
					long input = row.getLong("input");
					long output = row.getLong("output");
					long duration = row.getLong("duration");
					boolean measured = !row.wasNull();
					int calls = row.getInt("calls");
					BigDecimal cost = row.getBigDecimal("cost");
					return new CallSummary(typical, calls, input, output, calls == 0 ? null : cost,
							measured ? Math.round(duration / 1000.0) : null, typicalCost, monthCost);
				}, kind, user, java.sql.Timestamp.from(since));
	}

	private static Duration min(Duration a, Duration b) {
		return a.compareTo(b) <= 0 ? a : b;
	}

	private static ErrorResponseException problem(HttpStatus status, String detail) {
		return new ErrorResponseException(status, ProblemDetail.forStatusAndDetail(status, detail), null);
	}

}
