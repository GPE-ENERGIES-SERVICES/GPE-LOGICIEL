package eu.gpefrance.tenders.analysis;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * What an administrator sets about the AI from the screen: a pause and the
 * monthly ceiling. The provider, its key and the permission to send the
 * documents stay on the server.
 */
@Component
public class AiSettings {

	private final JdbcTemplate jdbc;

	private final AnalysisProperties properties;

	private final Clock clock;

	public AiSettings(JdbcTemplate jdbc, AnalysisProperties properties, Clock clock) {
		this.jdbc = jdbc;
		this.properties = properties;
		this.clock = clock;
	}

	/**
	 * @param monthlyBudget ceiling of the month in US dollars, the one of the server until one is set here,
	 * null for none
	 */
	public record Current(boolean paused, BigDecimal monthlyBudget, Instant updatedAt, String updatedBy) {
	}

	Current current() {
		return jdbc.queryForObject("SELECT paused, monthly_budget, updated_at, updated_by FROM ai_setting",
				(row, index) -> {
					BigDecimal budget = row.getBigDecimal("monthly_budget");
					Timestamp updated = row.getTimestamp("updated_at");
					return new Current(row.getBoolean("paused"), budget == null ? properties.monthlyBudget() : budget,
							updated == null ? null : updated.toInstant(), row.getString("updated_by"));
				});
	}

	void change(boolean paused, BigDecimal monthlyBudget, String by) {
		jdbc.update("UPDATE ai_setting SET paused = ?, monthly_budget = ?, updated_at = ?, updated_by = ?", paused,
				monthlyBudget, Timestamp.from(clock.instant()), by);
	}

}
