package eu.gpefrance.tenders.incident;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import eu.gpefrance.tenders.incident.IncidentJournal.Incident;
import eu.gpefrance.tenders.user.AppUserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** The failures of the software: anyone's page reports its own, administrators read them. */
@RestController
@RequestMapping("/api/incidents")
public class IncidentController {

	private final IncidentJournal journal;

	public IncidentController(IncidentJournal journal) {
		this.journal = journal;
	}

	public record Crash(@NotBlank @Size(max = 300) String page, @NotBlank @Size(max = 4000) String detail) {
	}

	@PostMapping
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void crashed(@Valid @RequestBody Crash crash, @AuthenticationPrincipal AppUserPrincipal user) {
		journal.crashed(crash.page(), crash.detail(), user.displayName());
	}

	@GetMapping
	public List<Incident> open() {
		return journal.open();
	}

	@PostMapping("/{id}/resolve")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void resolve(@PathVariable long id, @AuthenticationPrincipal AppUserPrincipal user) {
		journal.resolve(id, user.displayName());
	}

}
