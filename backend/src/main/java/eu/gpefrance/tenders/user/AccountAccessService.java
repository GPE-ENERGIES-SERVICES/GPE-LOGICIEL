package eu.gpefrance.tenders.user;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.Base64;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import eu.gpefrance.tenders.mail.MailFailedException;
import eu.gpefrance.tenders.mail.MailProperties;
import eu.gpefrance.tenders.mail.Mailer;
import eu.gpefrance.tenders.user.AccountCodes.Purpose;

/** Getting into an account by mail: a forgotten password, and the code asked after the password. */
@Service
public class AccountAccessService {

	private static final Logger log = LoggerFactory.getLogger(AccountAccessService.class);

	private static final Duration CODE_VALIDITY = Duration.ofMinutes(10);

	private static final Duration LINK_VALIDITY = Duration.ofMinutes(30);

	/** Asking again and again never fills the mailbox of someone. */
	private static final Duration BETWEEN_LINKS = Duration.ofMinutes(2);

	private final SecureRandom random = new SecureRandom();

	private final AppUserRepository users;

	private final UserService userService;

	private final AccountCodes codes;

	private final Mailer mailer;

	private final MailProperties mail;

	private final TaskExecutor executor;

	public AccountAccessService(AppUserRepository users, UserService userService, AccountCodes codes, Mailer mailer,
			MailProperties mail, @Qualifier("applicationTaskExecutor") TaskExecutor executor) {
		this.users = users;
		this.userService = userService;
		this.codes = codes;
		this.mailer = mailer;
		this.mail = mail;
		this.executor = executor;
	}

	/** @throws MailFailedException when it does not leave */
	void sendLoginCode(AppUserPrincipal user) {
		sendCode(user, Purpose.LOGIN, "Votre code de connexion : ");
	}

	void checkLoginCode(Long id, String code) {
		codes.check(id, Purpose.LOGIN, code);
	}

	/** First step of turning it on: the password, then a code, so that nobody locks themselves out. */
	void startSecondFactor(AppUserPrincipal user, String password) {
		userService.checkPassword(user.id(), password);
		sendCode(user, Purpose.ACTIVATION, "Votre code pour activer la double vérification : ");
	}

	void confirmSecondFactor(Long id, String code) {
		codes.check(id, Purpose.ACTIVATION, code);
		userService.setSecondFactor(id, true);
	}

	void stopSecondFactor(Long id, String password) {
		userService.checkPassword(id, password);
		userService.setSecondFactor(id, false);
	}

	/**
	 * Answers the same thing, in the same time, whether or not the address has an
	 * account: the rest is done apart.
	 */
	void forgotPassword(String email) {
		if (!mailer.ready()) {
			throw new UserRuleException(
					"Le logiciel ne peut pas encore envoyer de mail : demandez un nouveau mot de passe à un administrateur.");
		}
		executor.execute(() -> sendLink(email));
	}

	private void sendLink(String email) {
		users.findByEmail(AppUser.normalizeEmail(email))
			.filter(AppUser::isEnabled)
			.filter(user -> !codes.madeWithin(user.getId(), Purpose.RESET, BETWEEN_LINKS))
			.ifPresent(user -> {
				byte[] bytes = new byte[32];
				random.nextBytes(bytes);
				String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
				codes.save(user.getId(), Purpose.RESET, token, LINK_VALIDITY);
				try {
					// After the #, the token never reaches the logs of a server.
					mailer.send(user.getEmail(), "Choisir un nouveau mot de passe", """
							Bonjour %s,

							Pour choisir un nouveau mot de passe, ouvrez ce lien dans les 30 minutes :
							%s

							Vous n'avez rien demandé ? Ignorez ce mail : votre mot de passe ne change pas.
							""".formatted(user.getDisplayName(), mail.link("/login/reset#" + token)));
				}
				catch (MailFailedException ex) {
					// Another link may be asked at once.
					codes.forget(user.getId());
					log.warn("Reset link of account {} not sent: {}", user.getId(), ex.getReason());
				}
			});
	}

	@Transactional
	void resetPassword(String token, String newPassword) {
		Long id = codes.consume(Purpose.RESET, token)
			.orElseThrow(() -> new UserRuleException("Ce lien n'est plus valable : demandez-en un nouveau."));
		userService.resetPassword(id, newPassword);
	}

	private void sendCode(AppUserPrincipal user, Purpose purpose, String subject) {
		String code = "%06d".formatted(random.nextInt(1_000_000));
		codes.save(user.id(), purpose, code, CODE_VALIDITY);
		mailer.send(user.email(), subject + code, """
				Bonjour %s,

				Votre code : %s
				Il est valable 10 minutes. Ne le donnez à personne.

				Vous n'avez rien demandé ? Quelqu'un connaît peut-être votre mot de passe : changez-le.
				""".formatted(user.displayName(), code));
	}

}
