package eu.gpefrance.tenders.user;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Three passwords may be tried for an address, then none for a quarter of an hour. */
@Component
public class LoginAttempts {

	static final int MAX = 3;

	static final Duration LOCK = Duration.ofMinutes(15);

	private final JdbcClient jdbc;

	private final Clock clock;

	public LoginAttempts(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	/**
	 * Counted before the password is checked, in one statement: passwords sent at
	 * the same time cannot go past the limit. Kept even when what follows is undone.
	 * @return how many more may be tried if this one is wrong
	 * @throws LoginLockedException when the limit was already reached
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public int begin(String email) {
		Instant now = clock.instant();
		jdbc.sql("DELETE FROM login_attempt WHERE last_at <= ?").param(Timestamp.from(now.minus(LOCK))).update();
		Attempt attempt = jdbc.sql("""
				INSERT INTO login_attempt AS a (email, failures, last_at) VALUES (:email, 1, :now)
				ON CONFLICT (email) DO UPDATE SET failures = a.failures + 1,
					last_at = CASE WHEN a.failures < :max THEN excluded.last_at ELSE a.last_at END
				RETURNING failures, last_at""")
			.param("email", AppUser.normalizeEmail(email))
			.param("now", Timestamp.from(now))
			.param("max", MAX)
			.query((row, i) -> new Attempt(row.getInt("failures"), row.getTimestamp("last_at").toInstant()))
			.single();
		if (attempt.failures() > MAX) {
			throw locked(Duration.between(now, attempt.lastAt().plus(LOCK)));
		}
		return MAX - attempt.failures();
	}

	static LoginLockedException locked(Duration left) {
		return new LoginLockedException(Math.max(1, (left.toSeconds() + 59) / 60));
	}

	/** The person proved who they are. */
	void clear(String email) {
		jdbc.sql("DELETE FROM login_attempt WHERE email = ?").param(AppUser.normalizeEmail(email)).update();
	}

	private record Attempt(int failures, Instant lastAt) {
	}

}
