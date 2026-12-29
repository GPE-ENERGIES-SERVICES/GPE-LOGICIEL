package eu.gpefrance.tenders.notification;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import eu.gpefrance.tenders.notification.NotificationService.Choices;
import eu.gpefrance.tenders.notification.NotificationService.Frequency;
import eu.gpefrance.tenders.notification.NotificationService.Settings;
import eu.gpefrance.tenders.user.AppUserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

/** The reminders by mail of the logged-in user. */
@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

	private final NotificationService service;

	public NotificationController(NotificationService service) {
		this.service = service;
	}

	public record Request(@Email @Size(max = 255) String email, @Min(1) @Max(365) Integer expiryDays,
			Frequency alertFrequency) {
	}

	@GetMapping("/settings")
	public Settings settings(@AuthenticationPrincipal AppUserPrincipal user) {
		return service.settings(user.id());
	}

	@PutMapping("/settings")
	public Settings change(@Valid @RequestBody Request request, @AuthenticationPrincipal AppUserPrincipal user) {
		return service.change(user.id(), new Choices(request.email(), request.expiryDays(), request.alertFrequency()));
	}

	@PostMapping("/test")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void test(@AuthenticationPrincipal AppUserPrincipal user) {
		service.test(user.id());
	}

}
