package eu.gpefrance.tenders.analysis;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import eu.gpefrance.tenders.analysis.AiWork.State;

/** The reading of a consultation file, its analyses, and the calls a page waits for (estimates, forms, pieces). */
@Component
class AiWorks implements AiWork.Source {

	/** Once a file is read, its analysis is queued within this time: the reading is not said to be over before. */
	private static final Duration THEN_ANALYSED = Duration.ofSeconds(10);

	private final JdbcTemplate jdbc;

	private final Clock clock;

	AiWorks(JdbcTemplate jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	@Override
	public List<AiWork> works(String user, Instant since) {
		List<AiWork> works = new ArrayList<>(readings(user, since));
		works.addAll(analyses(user, since));
		works.addAll(calls(user, since));
		return works;
	}

	/** The file given last for a tender, as long as no analysis has taken over from its reading. */
	private List<AiWork> readings(String user, Instant since) {
		Timestamp settled = Timestamp.from(clock.instant().minus(THEN_ANALYSED));
		return jdbc.query("""
				SELECT * FROM (
				    SELECT DISTINCT ON (d.tender_id) d.*, t.title,
				           (SELECT count(*) FROM document f WHERE f.dossier_id = d.id) AS total,
				           (SELECT count(*) FROM document f WHERE f.dossier_id = d.id AND f.state <> 'PENDING') AS done
				    FROM dossier d JOIN tender t ON t.id = d.tender_id ORDER BY d.tender_id, d.version DESC) last
				WHERE uploaded_by = ? AND (status IN ('PENDING', 'PROCESSING') OR processed_at >= ?)
				  AND NOT EXISTS (SELECT 1 FROM analysis a WHERE a.dossier_id = last.id AND a.kind = 'DCE_SUMMARY')
				ORDER BY id""", (row, n) -> {
			String status = row.getString("status");
			State state = "FAILED".equals(status) ? State.FAILED
					: "DONE".equals(status) && !row.getTimestamp("processed_at").after(settled) ? State.DONE : State.RUNNING;
			return new AiWork("reading-" + row.getLong("id"), "DCE_READING", state, row.getString("title"),
					"/tenders/" + row.getLong("tender_id") + "#dce", row.getTimestamp("uploaded_at").toInstant(),
					row.getInt("done"), row.getInt("total"),
					state == State.FAILED ? "Le dossier n'a pas pu être lu en entier." : null,
					state == State.FAILED ? "/api/dossiers/" + row.getLong("id") + "/retry" : null);
		}, user, Timestamp.from(since));
	}

	/** The last analysis of each kind of a tender: one done again since hides the failed one. */
	private List<AiWork> analyses(String user, Instant since) {
		return jdbc.query("""
				SELECT * FROM (
				    SELECT DISTINCT ON (a.tender_id, a.kind) a.id, a.kind, a.status, a.tender_id, a.dossier_id,
				           a.error_message, a.created_at, a.next_attempt_at, coalesce(a.started_at, a.created_at) AS started, a.finished_at,
				           coalesce(a.requested_by, d.uploaded_by) AS person, t.title
				    FROM analysis a JOIN dossier d ON d.id = a.dossier_id JOIN tender t ON t.id = a.tender_id
				    ORDER BY a.tender_id, a.kind, a.id DESC) last
				WHERE person = ? AND (status = 'PROCESSING' OR (status IN ('PENDING', 'RETRY_WAITING') AND created_at >= ?)
				    OR (status IN ('DONE', 'FAILED') AND finished_at >= ?))
				ORDER BY id""", (row, n) -> {
			long id = row.getLong("id");
			String status = row.getString("status");
			boolean financial = AnalysisKind.FINANCIAL.name().equals(row.getString("kind"));
			State state = switch (status) {
				case "PROCESSING" -> State.RUNNING;
				case "DONE" -> State.DONE;
				case "FAILED" -> State.FAILED;
				default -> State.WAITING;
			};
			String resume = switch (status) {
				case "FAILED" -> "/api/dossiers/" + row.getLong("dossier_id")
						+ (financial ? "/financial-analyses" : "/analyses") + "?force=true";
				case "RETRY_WAITING" -> "/api/analyses/" + id + "/send-now";
				default -> null;
			};
			return new AiWork("analysis-" + id, row.getString("kind"), state, row.getString("title"),
					"/tenders/" + row.getLong("tender_id") + (financial ? "#chiffrage" : "#fiche"),
					row.getTimestamp("started").toInstant(), null, null,
					"PENDING".equals(status) && row.getTimestamp("next_attempt_at") != null
							&& row.getTimestamp("next_attempt_at").toInstant().isAfter(clock.instant())
									? "Elle part toute seule dans moins de deux minutes." : row.getString("error_message"),
					resume);
		}, user, Timestamp.from(since), Timestamp.from(since));
	}

	/** The last call of each kind asked from a page: several calls of one work, or a new try, show once. */
	private List<AiWork> calls(String user, Instant since) {
		return jdbc.query("""
				SELECT DISTINCT ON (c.kind, c.page) c.*, t.title FROM ai_call c LEFT JOIN tender t ON t.id = c.tender_id
				WHERE c.created_by = ? AND c.page IS NOT NULL AND c.created_at >= ?
				ORDER BY c.kind, c.page, c.id DESC""", (row, n) -> {
			State state = switch (row.getString("status")) {
				case "RUNNING" -> State.RUNNING;
				case "DONE" -> State.DONE;
				default -> State.FAILED;
			};
			String message = state != State.FAILED ? null
					: "INTERRUPTED".equals(row.getString("status")) ? "Le serveur s'est arrêté pendant ce travail."
							: FailureKind.labelOf(row.getString("error_kind"));
			return new AiWork("call-" + row.getLong("id"), row.getString("kind"), state, row.getString("title"),
					row.getString("page"), row.getTimestamp("created_at").toInstant(), null, null, message,
					state == State.FAILED && row.getBoolean("resumable") ? row.getString("request_path") : null);
		}, user, Timestamp.from(since));
	}

}
