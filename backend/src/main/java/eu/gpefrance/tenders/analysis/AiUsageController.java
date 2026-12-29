package eu.gpefrance.tenders.analysis;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import eu.gpefrance.tenders.analysis.AiUsageService.Call;
import eu.gpefrance.tenders.analysis.AiUsageService.Overview;
import eu.gpefrance.tenders.analysis.AiUsageService.PageOf;
import eu.gpefrance.tenders.analysis.AiUsageService.PersonUse;
import eu.gpefrance.tenders.analysis.AiUsageService.TenderCost;
import eu.gpefrance.tenders.user.AppUserPrincipal;
import eu.gpefrance.tenders.user.UserNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** What the AI cost, for the supervision; administrators only (see SecurityConfiguration). */
@RestController
@Validated
public class AiUsageController {

	private static final Logger log = LoggerFactory.getLogger(AiUsageController.class);

	private final AiUsageService usage;

	private final UserAiBudget people;

	private final AiSettings settings;

	private final List<ExtractionClient> clients;

	private final AnalysisProperties properties;

	public AiUsageController(AiUsageService usage, UserAiBudget people, AiSettings settings,
			List<ExtractionClient> clients, AnalysisProperties properties) {
		this.settings = settings;
		this.clients = clients;
		this.properties = properties;
		this.usage = usage;
		this.people = people;
	}

	/** @param monthly in US dollars, null for no ceiling */
	public record BudgetRequest(@DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal monthly) {
	}

	/** @param monthlyBudget in US dollars; required, so that the AI is never left without a ceiling from the screen */
	public record SettingsRequest(boolean paused,
			@NotNull @DecimalMin("0") @Digits(integer = 6, fraction = 2) BigDecimal monthlyBudget) {
	}

	@PutMapping("/api/ai-usage/settings")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void changeSettings(@Valid @RequestBody SettingsRequest request,
			@AuthenticationPrincipal AppUserPrincipal user) {
		settings.change(request.paused(), request.monthlyBudget(), user.displayName());
		log.info("AI settings changed by account {}: paused={}, monthly ceiling {}", user.id(), request.paused(),
				request.monthlyBudget());
	}

	public record ConnectionResponse(boolean ok, String message) {
	}

	/** Asks the provider whether it accepts the key: free, no document is sent. */
	@PostMapping("/api/ai-usage/connection-test")
	public ConnectionResponse testConnection() {
		ExtractionClient client = clients.stream()
			.filter(candidate -> properties.provider().equalsIgnoreCase(candidate.provider()))
			.findFirst()
			.orElse(null);
		if (client == null) {
			return new ConnectionResponse(false, "Aucun fournisseur d'IA n'est choisi sur le serveur.");
		}
		try {
			client.check();
			return new ConnectionResponse(true, "La clé est acceptée et le modèle est disponible.");
		}
		catch (ProviderException ex) {
			log.warn("AI connection test failed: {} {}", ex.kind(), SecretRedactor.redact(ex.getMessage()));
			return new ConnectionResponse(false, ex.kind().label() + ".");
		}
	}

	@GetMapping("/api/ai-usage/users")
	public List<PersonUse> people() {
		return usage.people();
	}

	@PutMapping("/api/ai-usage/users/{id}/budget")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void changeBudget(@PathVariable Long id, @Valid @RequestBody BudgetRequest request) {
		if (!people.change(id, request.monthly())) {
			throw new UserNotFoundException(id);
		}
		log.info("AI monthly ceiling of account {} set to {}", id, request.monthly());
	}

	/** @param since start of the period of the services; all the calls without it */
	@GetMapping("/api/ai-usage")
	public Overview overview(
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant since) {
		return usage.overview(since);
	}

	@GetMapping("/api/ai-usage/tenders")
	public PageOf<TenderCost> tenders(@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
		return usage.tenders(page, size);
	}

	/** @param sort "cost" for the most expensive first, the latest first otherwise */
	@GetMapping("/api/ai-usage/calls")
	public PageOf<Call> calls(@RequestParam(required = false) @Pattern(regexp = "[A-Z_]{1,30}") String kind,
			@RequestParam(required = false) @Pattern(regexp = "RUNNING|DONE|FAILED|INTERRUPTED") String status,
			@RequestParam(required = false) Long tenderId,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
			@RequestParam(defaultValue = "date") @Pattern(regexp = "date|cost") String sort,
			@RequestParam(defaultValue = "0") @Min(0) int page,
			@RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
		return usage.calls(kind, status, tenderId, from, to, "cost".equals(sort), page, size);
	}

}
