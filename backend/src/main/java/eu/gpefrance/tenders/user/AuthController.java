package eu.gpefrance.tenders.user;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

	/** The account whose password was right and whose code is awaited, in a session that opens nothing yet. */
	private static final String PENDING = "gpe.pendingAccount";

	private static final String PENDING_VERSION = "gpe.pendingVersion";

	private final AuthenticationManager authenticationManager;

	private final SecurityContextRepository securityContextRepository;

	private final SecurityContextHolderStrategy securityContextHolder = SecurityContextHolder
		.getContextHolderStrategy();

	private final SessionAuthenticationStrategy sessionStrategy = new ChangeSessionIdAuthenticationStrategy();

	private final UserService userService;

	private final AccountAccessService access;

	private final LoginAttempts attempts;

	private final AppUserDetailsService users;

	public AuthController(AuthenticationManager authenticationManager,
			SecurityContextRepository securityContextRepository, UserService userService,
			AccountAccessService access, LoginAttempts attempts, AppUserDetailsService users) {
		this.access = access;
		this.attempts = attempts;
		this.users = users;
		this.authenticationManager = authenticationManager;
		this.securityContextRepository = securityContextRepository;
		this.userService = userService;
	}

	/**
	 * Makes sure the browser has a CSRF cookie before its first POST.
	 */
	@GetMapping("/csrf")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void csrf(CsrfToken token) {
		token.getToken();
	}

	/** @return the signed-in user, or {@link CodeRequired} when a code was sent */
	@PostMapping("/login")
	public Object login(@Valid @RequestBody LoginRequest login, HttpServletRequest request,
			HttpServletResponse response) {
		int left = attempts.begin(login.email());
		Authentication result;
		try {
			result = authenticationManager
				.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(login.email(), login.password()));
		}
		catch (AuthenticationException ex) {
			if (left == 0) {
				throw LoginAttempts.locked(LoginAttempts.LOCK);
			}
			throw new ErrorResponseException(HttpStatus.UNAUTHORIZED, ProblemDetail.forStatusAndDetail(
					HttpStatus.UNAUTHORIZED, "Adresse ou mot de passe incorrect. Il vous reste " + left
							+ (left > 1 ? " essais." : " essai.")),
					ex);
		}
		AppUserPrincipal principal = ((AppUserPrincipal) result.getPrincipal()).withoutPassword();
		if (userService.account(principal.id()).secondFactor()) {
			int version = userService.sessionVersion(principal.id());
			access.sendLoginCode(principal);
			request.getSession().setAttribute(PENDING, principal.id());
			request.getSession().setAttribute(PENDING_VERSION, version);
			return new CodeRequired(true);
		}
		return open(principal, request, response);
	}

	/** Second step of a sign-in, in the browser that gave the password. */
	@PostMapping("/login/code")
	public CurrentUserResponse loginCode(@Valid @RequestBody CodeRequest body, HttpServletRequest request,
			HttpServletResponse response) {
		HttpSession session = request.getSession(false);
		if (session == null || !(session.getAttribute(PENDING) instanceof Long id)
				|| !users.isSessionValid(id, (Integer) session.getAttribute(PENDING_VERSION))) {
			throw new UserRuleException("La connexion a expiré : recommencez avec votre mot de passe.");
		}
		access.checkLoginCode(id, body.code());
		session.removeAttribute(PENDING);
		session.removeAttribute(PENDING_VERSION);
		return open(users.principal(id), request, response);
	}

	private CurrentUserResponse open(AppUserPrincipal principal, HttpServletRequest request,
			HttpServletResponse response) {
		attempts.clear(principal.email());
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(principal, null,
				principal.getAuthorities());

		sessionStrategy.onAuthentication(authentication, request, response);
		SecurityContext context = securityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		securityContextHolder.setContext(context);
		securityContextRepository.saveContext(context, request, response);
		SessionCheckFilter.bind(request.getSession(), principal.id(), userService.signedIn(principal.id()));
		return CurrentUserResponse.from(principal);
	}

	/** Always the same answer: it never says whether the address has an account. */
	@PostMapping("/password/forgot")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
		access.forgotPassword(request.email());
	}

	@PostMapping("/password/reset")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
		access.resetPassword(request.token(), request.newPassword());
	}

	@PostMapping("/second-factor/start")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void startSecondFactor(@AuthenticationPrincipal AppUserPrincipal principal,
			@Valid @RequestBody CheckPasswordRequest request) {
		access.startSecondFactor(principal, request.currentPassword());
	}

	@PostMapping("/second-factor/confirm")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void confirmSecondFactor(@AuthenticationPrincipal AppUserPrincipal principal,
			@Valid @RequestBody CodeRequest request) {
		access.confirmSecondFactor(principal.id(), request.code());
	}

	@PostMapping("/second-factor/stop")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void stopSecondFactor(@AuthenticationPrincipal AppUserPrincipal principal,
			@Valid @RequestBody CheckPasswordRequest request) {
		access.stopSecondFactor(principal.id(), request.currentPassword());
	}

	@GetMapping("/me")
	public CurrentUserResponse me(@AuthenticationPrincipal AppUserPrincipal principal) {
		return CurrentUserResponse.from(principal);
	}

	/** The account of the signed-in user, with its dates. */
	@GetMapping("/account")
	public UserResponse account(@AuthenticationPrincipal AppUserPrincipal principal) {
		return userService.account(principal.id());
	}

	@PostMapping("/password/check")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void checkPassword(@AuthenticationPrincipal AppUserPrincipal principal,
			@Valid @RequestBody CheckPasswordRequest request) {
		userService.checkPassword(principal.id(), request.currentPassword());
	}

	/** The signed-in user changes his own password, giving the current one; only this session stays open. */
	@PutMapping("/password")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void changePassword(@AuthenticationPrincipal AppUserPrincipal principal,
			@Valid @RequestBody ChangePasswordRequest request, HttpServletRequest http) {
		int version = userService.changeOwnPassword(principal.id(), request.currentPassword(), request.newPassword());
		SessionCheckFilter.bind(http.getSession(), principal.id(), version);
	}

	/** Signs the user out everywhere but here. */
	@PostMapping("/sessions/end-others")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void endOtherSessions(@AuthenticationPrincipal AppUserPrincipal principal, HttpServletRequest http) {
		SessionCheckFilter.bind(http.getSession(), principal.id(), userService.endSessions(principal.id()));
	}

	public record LoginRequest(@NotBlank @Size(max = 255) String email, @NotBlank String password) {
	}

	public record CodeRequired(boolean codeRequired) {
	}

	public record CodeRequest(@NotNull @Pattern(regexp = "\\d{6}") String code) {
	}

	public record ForgotPasswordRequest(@NotBlank @Email @Size(max = 255) String email) {
	}

	public record ResetPasswordRequest(@NotBlank @Size(max = 100) String token,
			@NotNull @Size(min = 12, max = 128, message = CreateUserRequest.PASSWORD_RULE) String newPassword) {
	}

	public record CheckPasswordRequest(@NotBlank String currentPassword) {
	}

	public record ChangePasswordRequest(@NotBlank String currentPassword,
			@NotNull @Size(min = 12, max = 128, message = CreateUserRequest.PASSWORD_RULE) String newPassword) {
	}

	/** @param seesCosts sees the purchase prices and the margins */
	public record CurrentUserResponse(Long id, String email, String displayName, Role role, boolean seesCosts) {

		static CurrentUserResponse from(AppUserPrincipal principal) {
			return new CurrentUserResponse(principal.id(), principal.email(), principal.displayName(),
					principal.role(), principal.seesCosts());
		}

	}

}
