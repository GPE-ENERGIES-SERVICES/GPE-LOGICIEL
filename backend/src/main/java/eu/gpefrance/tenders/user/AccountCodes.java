package eu.gpefrance.tenders.user;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * The codes and links sent to someone to prove who they are: usable once, for a
 * few minutes. How they are sent is up to the caller.
 */
@Component
public class AccountCodes {

	enum Purpose {

		/** Asked after the password. */
		LOGIN,
		/** Proves the codes arrive, before they are asked at each sign-in. */
		ACTIVATION,
		/** The link of a forgotten password. */
		RESET

	}

	private static final int MAX_ATTEMPTS = 3;

	private final JdbcClient jdbc;

	private final Clock clock;

	public AccountCodes(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/** Replaces the previous one of the same purpose. */
	void save(Long userId, Purpose purpose, String code, Duration validity) {
		jdbc.sql("""
				INSERT INTO account_code (user_id, purpose, code_hash, created_at, expires_at)
				VALUES (:user, :purpose, :hash, :now, :end)
				ON CONFLICT (user_id, purpose) DO UPDATE SET code_hash = excluded.code_hash,
					created_at = excluded.created_at, expires_at = excluded.expires_at, attempts = 0""")
			.param("user", userId)
			.param("purpose", purpose.name())
			.param("hash", hash(code))
			.param("now", now())
			.param("end", Timestamp.from(clock.instant().plus(validity)))
			.update();
	}

	/** Whether one was made less than this long ago. */
	boolean madeWithin(Long userId, Purpose purpose, Duration delay) {
		return jdbc.sql("SELECT count(*) FROM account_code WHERE user_id = ? AND purpose = ? AND created_at > ?")
			.params(userId, purpose.name(), Timestamp.from(clock.instant().minus(delay)))
			.query(Integer.class)
			.single() > 0;
	}

	/**
	 * Checks a code typed by its owner; the try is counted before it is compared.
	 * @throws UserRuleException when it is wrong, or can no longer be used
	 */
	void check(Long userId, Purpose purpose, String code) {
		Awaited awaited = jdbc.sql("""
				UPDATE account_code SET attempts = attempts + 1
				WHERE user_id = ? AND purpose = ? AND attempts < ? AND expires_at > ?
				RETURNING code_hash, attempts""")
			.params(userId, purpose.name(), MAX_ATTEMPTS, now())
			.query(Awaited.class)
			.optional()
			.orElseThrow(() -> new UserRuleException("Ce code n'est plus valable : demandez-en un nouveau."));
		if (!awaited.codeHash().equals(hash(code))) {
			int left = MAX_ATTEMPTS - awaited.attempts();
			throw new UserRuleException(left == 0 ? "Code incorrect, trois fois de suite : demandez-en un nouveau."
					: "Code incorrect. Il vous reste " + left + (left > 1 ? " essais." : " essai."));
		}
		int used = jdbc.sql("DELETE FROM account_code WHERE user_id = ? AND purpose = ? AND code_hash = ?")
			.params(userId, purpose.name(), awaited.codeHash())
			.update();
		if (used == 0) {
			throw new UserRuleException("Ce code a déjà servi : demandez-en un nouveau.");
		}
	}

	/** The account a link was sent to; the link cannot be used again. */
	Optional<Long> consume(Purpose purpose, String token) {
		return jdbc.sql("DELETE FROM account_code WHERE purpose = ? AND code_hash = ? AND expires_at > ? RETURNING user_id")
			.params(purpose.name(), hash(token), now())
			.query(Long.class)
			.optional();
	}

	void forget(Long userId) {
		jdbc.sql("DELETE FROM account_code WHERE user_id = ?").param(userId).update();
	}

	private Timestamp now() {
		return Timestamp.from(clock.instant());
	}

	private static String hash(String code) {
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(code.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

	private record Awaited(String codeHash, int attempts) {
	}

}
