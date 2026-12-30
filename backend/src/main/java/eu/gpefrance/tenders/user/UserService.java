package eu.gpefrance.tenders.user;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class UserService {

	private static final Logger log = LoggerFactory.getLogger(UserService.class);

	private static final String NAME_TAKEN = "Un autre compte porte déjà ce nom : ajoutez par exemple une initiale";

	private final AppUserRepository users;

	private final PasswordEncoder passwordEncoder;

	private final BootstrapAdminProperties bootstrapAdmin;

	private final Clock clock;

	private final ApplicationEventPublisher events;

	private final AccountCodes codes;

	private final LoginAttempts attempts;

	public UserService(AppUserRepository users, PasswordEncoder passwordEncoder,
			BootstrapAdminProperties bootstrapAdmin, Clock clock, ApplicationEventPublisher events,
			AccountCodes codes, LoginAttempts attempts) {
		this.codes = codes;
		this.attempts = attempts;
		this.events = events;
		this.users = users;
		this.passwordEncoder = passwordEncoder;
		this.bootstrapAdmin = bootstrapAdmin;
		this.clock = clock;
	}

	@EventListener(ApplicationReadyEvent.class)
	@Transactional
	public void createFirstAdmin() {
		if (users.count() > 0) {
			return;
		}
		if (isBlank(bootstrapAdmin.email()) || isBlank(bootstrapAdmin.password())) {
			log.warn("No account exists: set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to create one");
			return;
		}
		// The example of the documentation is known to everyone.
		if (bootstrapAdmin.password().length() < 12 || bootstrapAdmin.password().startsWith("change-me")) {
			log.error("No account created: choose your own BOOTSTRAP_ADMIN_PASSWORD, of 12 characters or more");
			return;
		}
		String name = isBlank(bootstrapAdmin.name()) ? "Administrateur" : bootstrapAdmin.name();
		users.save(new AppUser(bootstrapAdmin.email(), name, passwordEncoder.encode(bootstrapAdmin.password()),
				Role.ADMIN, clock.instant()));
		log.info("First administrator account created for {}", bootstrapAdmin.email());
	}

	@Transactional(readOnly = true)
	public List<UserResponse> list() {
		return users.findAllByOrderByDisplayName().stream().map(UserResponse::from).toList();
	}

	@Transactional
	public UserResponse create(CreateUserRequest request) {
		String email = AppUser.normalizeEmail(request.email());
		if (users.existsByEmail(email)) {
			throw new UserRuleException("Un compte existe déjà pour " + email);
		}
		// The work done is signed with the name, and the AI it used is counted by it.
		if (users.existsByDisplayNameIgnoreCase(request.displayName().strip())) {
			throw new UserRuleException(NAME_TAKEN);
		}
		AppUser user = users.save(new AppUser(email, request.displayName(), passwordEncoder.encode(request.password()),
				request.role(), clock.instant()));
		return UserResponse.from(user);
	}

	@Transactional
	public UserResponse update(Long id, UpdateUserRequest request) {
		AppUser user = users.findById(id).orElseThrow(() -> new UserNotFoundException(id));
		if (users.existsByDisplayNameIgnoreCaseAndIdNot(request.displayName().strip(), id)) {
			throw new UserRuleException(NAME_TAKEN);
		}
		boolean losesAdmin = user.getRole() == Role.ADMIN && user.isEnabled()
				&& (request.role() != Role.ADMIN || !request.enabled());
		if (losesAdmin && users.countByRoleAndEnabledTrue(Role.ADMIN) <= 1) {
			throw new UserRuleException("Il doit rester au moins un administrateur actif");
		}
		boolean wasEnabled = user.isEnabled();
		user.update(request.displayName(), request.role(), request.enabled(),
				request.seesCosts() == null ? user.seesCosts() : request.seesCosts());
		if (wasEnabled != user.isEnabled()) {
			log.info("Account {} {}", id, user.isEnabled() ? "enabled" : "disabled");
			events.publishEvent(new UserStatusChangedEvent(id, user.isEnabled()));
		}
		if (!isBlank(request.password())) {
			// Also the way back in for someone who no longer receives the codes.
			user.setSecondFactor(false);
			replacePassword(user, request.password(), null);
		}
		return UserResponse.from(user);
	}

	@Transactional(readOnly = true)
	public UserResponse account(Long id) {
		return UserResponse.from(find(id));
	}

	/** @return the version of the account the new session is tied to */
	@Transactional
	public int signedIn(Long id) {
		users.recordLogin(id, clock.instant());
		return find(id).getSessionVersion();
	}

	/** Asked again before what protects the account changes; limited like the sign-in. */
	@Transactional
	public void checkPassword(Long id, String password) {
		AppUser user = find(id);
		attempts.begin(user.getEmail());
		if (!passwordEncoder.matches(password, user.getPasswordHash())) {
			throw new UserRuleException("Le mot de passe actuel est incorrect");
		}
		attempts.clear(user.getEmail());
	}

	/**
	 * The password a user changes himself: the current one is asked again, so that an
	 * open session left on a computer is not enough to take the account. Every session
	 * already open ends.
	 * @return the version of the account the current session is tied to again
	 */
	@Transactional
	public int changeOwnPassword(Long id, String currentPassword, String newPassword) {
		checkPassword(id, currentPassword);
		if (currentPassword.equals(newPassword)) {
			throw new UserRuleException("Le nouveau mot de passe est identique à l'actuel");
		}
		AppUser user = find(id);
		replacePassword(user, newPassword, clock.instant());
		log.info("Account {} changed its password", id);
		return user.getSessionVersion();
	}

	/** The password chosen from the link sent by mail. */
	@Transactional
	public void resetPassword(Long id, String newPassword) {
		AppUser user = find(id);
		replacePassword(user, newPassword, clock.instant());
		log.info("Account {} reset its password by mail", id);
	}

	/** The codes and links already sent stop working, and the wrong passwords are forgotten. */
	private void replacePassword(AppUser user, String password, Instant at) {
		user.changePassword(passwordEncoder.encode(password), at);
		codes.forget(user.getId());
		attempts.clear(user.getEmail());
	}

	@Transactional
	public void setSecondFactor(Long id, boolean on) {
		find(id).setSecondFactor(on);
		log.info("Second factor of account {} turned {}", id, on ? "on" : "off");
	}

	@Transactional(readOnly = true)
	public int sessionVersion(Long id) {
		return find(id).getSessionVersion();
	}

	/** Ends the sessions of the account, on every computer. */
	@Transactional
	public int endSessions(Long id) {
		AppUser user = find(id);
		user.endSessions();
		log.info("Sessions of account {} ended", id);
		return user.getSessionVersion();
	}

	private AppUser find(Long id) {
		return users.findById(id).orElseThrow(() -> new UserNotFoundException(id));
	}

	private static boolean isBlank(String value) {
		return value == null || value.isBlank();
	}

}
