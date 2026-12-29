package eu.gpefrance.tenders.analysis;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * What each person may spend on the AI in a month, beside the ceiling of the
 * whole software ({@link AnalysisGate}). An analysis started by itself counts
 * for who uploaded the file, so that the ceiling cannot be walked around.
 */
@Component
public class UserAiBudget {

	private final JdbcTemplate jdbc;

	private final AnalysisProperties properties;

	private final AnalysisGate gate;

	public UserAiBudget(JdbcTemplate jdbc, AnalysisProperties properties, AnalysisGate gate) {
		this.jdbc = jdbc;
		this.properties = properties;
		this.gate = gate;
	}

	/** The account of a name, its present one first, null for a name of no account. */
	Long account(String name) {
		if (name == null) {
			return null;
		}
		List<Long> ids = jdbc.queryForList("""
				SELECT id FROM app_user WHERE display_name = ? OR former_name = ?
				ORDER BY (display_name = ?) DESC, id DESC LIMIT 1""", Long.class, name, name, name);
		return ids.isEmpty() ? null : ids.getFirst();
	}

	/** The account an analysis counts for: who asked for it, otherwise who uploaded the file. */
	Long accountOfAnalysis(Long analysisId) {
		return account(jdbc.queryForObject("""
				SELECT coalesce(a.requested_by, d.uploaded_by) FROM analysis a
				LEFT JOIN dossier d ON d.id = a.dossier_id WHERE a.id = ?""", String.class, analysisId));
	}

	/**
	 * Why a call would exceed the ceiling of a person, empty when it may be sent.
	 * shortcut: the calls running at the same time are not counted yet, reserve their cost if ceilings are overrun
	 * @param characters size of what is sent; 0 to ask only whether the ceiling is reached
	 */
	Optional<String> refusal(Long account, long characters, int maxOutputTokens) {
		if (account == null) {
			return Optional.empty();
		}
		var person = jdbc.queryForMap("""
				SELECT u.display_name, u.ai_monthly_budget,
				       (SELECT coalesce(sum(cost), 0) FROM ai_call WHERE user_id = u.id AND created_at >= ?) AS spent
				FROM app_user u WHERE u.id = ?""", Timestamp.from(gate.monthStart()), account);
		BigDecimal budget = (BigDecimal) person.get("ai_monthly_budget");
		if (budget == null) {
			return Optional.empty();
		}
		BigDecimal spent = (BigDecimal) person.get("spent");
		BigDecimal estimate = characters == 0 ? null
				: properties.cost(characters / AnalysisGate.CHARACTERS_PER_TOKEN, maxOutputTokens);
		boolean reached = spent.compareTo(budget) >= 0;
		if (!reached && (estimate == null || spent.add(estimate).compareTo(budget) <= 0)) {
			return Optional.empty();
		}
		return Optional.of(String.format(Locale.FRANCE,
				"Plafond IA du mois de %s : %.2f $ dépensés sur %.2f $%s. Un administrateur peut l'augmenter dans "
						+ "Paramètres › Utilisateurs et droits.",
				person.get("display_name"), spent, budget, reached ? "" : ", cette demande pourrait le dépasser"));
	}

	/** @param budget in US dollars by month, null for no ceiling */
	boolean change(Long account, BigDecimal budget) {
		return jdbc.update("UPDATE app_user SET ai_monthly_budget = ? WHERE id = ?", budget, account) == 1;
	}

}
