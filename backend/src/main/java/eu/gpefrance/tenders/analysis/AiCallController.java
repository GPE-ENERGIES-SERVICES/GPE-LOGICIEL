package eu.gpefrance.tenders.analysis;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import eu.gpefrance.tenders.analysis.AiAssistant.CallSummary;
import eu.gpefrance.tenders.user.AppUserPrincipal;
import jakarta.validation.constraints.Pattern;

/**
 * What a call to the AI usually takes, and what the calls a user just asked
 * cost: shown beside the button that started them.
 */
@RestController
public class AiCallController {

	/** How long a work that ended may still be told to who asked for it. */
	private static final Duration TOLD = Duration.ofHours(12);

	private final AiAssistant ai;

	private final List<AiWork.Source> works;

	private final Clock clock;

	public AiCallController(AiAssistant ai, List<AiWork.Source> works, Clock clock) {
		this.ai = ai;
		this.works = works;
		this.clock = clock;
	}

	/** What the AI is doing for the user, whatever the page it was asked from, and what it just ended. */
	@GetMapping("/api/ai-works")
	public List<AiWork> works(@AuthenticationPrincipal AppUserPrincipal user) {
		Instant since = clock.instant().minus(TOLD);
		return works.stream().flatMap(source -> source.works(user.displayName(), since).stream()).toList();
	}

	/**
	 * @param kind MEMOIR_SECTION, RESPONSE_FORM, ESTIMATE_REVIEW...
	 * @param since the moment the user asked; without it, only the typical duration
	 */
	@GetMapping("/api/ai-calls/summary")
	public CallSummary summary(@RequestParam @Pattern(regexp = "[A-Z_]{1,30}") String kind,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since,
			@AuthenticationPrincipal AppUserPrincipal user) {
		return ai.summary(kind, since, user.displayName());
	}

}
