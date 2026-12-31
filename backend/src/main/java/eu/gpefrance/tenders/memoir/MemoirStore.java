package eu.gpefrance.tenders.memoir;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import eu.gpefrance.tenders.analysis.AiWork;

/**
 * The tables of the memoirs, read and written with plain SQL. The outline is
 * a tree: it is read whole and given in reading order, each section with its
 * level and its number (« 2.1.3 »).
 */
@Component
class MemoirStore {

	private final JdbcTemplate jdbc;

	MemoirStore(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * @param sections sections of the outline, proposed ones excluded
	 * @param written of them, those with a content
	 */
	public record MemoirRow(Long id, Long tenderId, String tenderTitle, String lotNumber, String title,
			MemoirStatus status, String outlineValidatedBy, Instant outlineValidatedAt, String createdBy,
			Instant createdAt, String updatedBy, Instant updatedAt, int sections, int written) {
	}

	/**
	 * @param level 1 for a part, 2 for a sub-part...
	 * @param number its place in the outline, « 2.1 »
	 * @param proposed suggested by the AI, waiting to be accepted
	 * @param contentOrigin MANUAL, AI or COMPANY
	 * @param proposal a content waiting for the user before it replaces the content
	 */
	public record SectionRow(Long id, Long memoirId, Long parentId, int position, int level, String number,
			String title, String description, boolean proposed, String content, String contentOrigin, String proposal,
			String proposalNote, List<Long> requirementIds, String updatedBy, Instant updatedAt) {
	}

	/**
	 * @param category CRITERION, SUBCRITERION, MANDATORY, FORM, MEANS, DEADLINE, METHOD, OTHER
	 * @param verified the quote was found on the page cited
	 * @param origin AI or USER
	 */
	public record RequirementRow(Long id, int position, String category, String text, String weight, Long documentId,
			Integer page, String quote, boolean verified, String origin) {
	}

	public record JobRow(Long id, String kind, String status, Long currentSectionId, int doneSteps, int totalSteps,
			boolean cancelRequested, String message, String startedBy, Instant startedAt, Instant finishedAt) {
	}

	public record RevisionRow(Long id, String content, String origin, String replacedBy, Instant createdAt) {
	}

	public record FileRow(Long id, Long memoirId, String fileName, String storagePath) {
	}

	/**
	 * @param textChars length of the text read in the file, 0 when none could be read
	 */
	public record LibraryRow(Long id, String title, LocalDate writtenOn, String context, String marketType,
			String activityCode, boolean useForAi, String fileName, long sizeBytes, int textChars, String uploadedBy,
			Instant uploadedAt) {
	}

	// Memoirs

	private static final String MEMOIR = """
			SELECT m.*, t.title AS tender_title,
			    (SELECT count(*) FROM memoir_section s WHERE s.memoir_id = m.id AND NOT s.proposed) AS sections,
			    (SELECT count(*) FROM memoir_section s WHERE s.memoir_id = m.id AND NOT s.proposed
			        AND s.content IS NOT NULL) AS written
			FROM memoir m LEFT JOIN tender t ON t.id = m.tender_id
			""";

	Long insertMemoir(Long tenderId, String lotNumber, String title, String user, Instant now) {
		return jdbc.queryForObject("""
				INSERT INTO memoir (tender_id, lot_number, title, status, created_by, created_at, updated_by, updated_at)
				VALUES (?, ?, ?, 'DRAFT', ?, ?, ?, ?) RETURNING id""", Long.class, tenderId, lotNumber, title, user,
				ts(now), user, ts(now));
	}

	List<MemoirRow> memoirs() {
		return jdbc.query(MEMOIR + " ORDER BY m.updated_at DESC, m.id DESC", MemoirStore::mapMemoir);
	}

	Optional<MemoirRow> memoir(Long id) {
		return jdbc.query(MEMOIR + " WHERE m.id = ?", MemoirStore::mapMemoir, id).stream().findFirst();
	}

	void updateMemoir(Long id, String title, String lotNumber, MemoirStatus status, String user, Instant now) {
		jdbc.update("UPDATE memoir SET title = ?, lot_number = ?, status = ?, updated_by = ?, updated_at = ? WHERE id = ?",
				title, lotNumber, status.name(), user, ts(now), id);
	}

	void setStatus(Long id, MemoirStatus status) {
		jdbc.update("UPDATE memoir SET status = ? WHERE id = ?", status.name(), id);
	}

	void touch(Long id, String user, Instant now) {
		jdbc.update("UPDATE memoir SET updated_by = ?, updated_at = ? WHERE id = ?", user, ts(now), id);
	}

	void validateOutline(Long id, String user, Instant now) {
		jdbc.update("""
				UPDATE memoir SET outline_validated_by = ?, outline_validated_at = ?, status = 'READY_TO_WRITE',
				    updated_by = ?, updated_at = ? WHERE id = ?""", user, ts(now), user, ts(now), id);
	}

	/** An outline changed after its validation is to be validated again. */
	void outlineChanged(Long id) {
		jdbc.update("""
				UPDATE memoir SET outline_validated_by = NULL, outline_validated_at = NULL,
				    status = CASE WHEN status IN ('DRAFT', 'READY_TO_WRITE') THEN 'OUTLINE_TO_VALIDATE' ELSE status END
				WHERE id = ?""", id);
	}

	void deleteMemoir(Long id) {
		jdbc.update("DELETE FROM memoir WHERE id = ?", id);
	}

	// Sections

	List<SectionRow> sections(Long memoirId) {
		Map<Long, List<Long>> links = new HashMap<>();
		jdbc.query("""
				SELECT l.section_id, l.requirement_id FROM memoir_section_requirement l
				JOIN memoir_section s ON s.id = l.section_id WHERE s.memoir_id = ? ORDER BY l.requirement_id""",
				row -> {
					links.computeIfAbsent(row.getLong(1), id -> new ArrayList<>()).add(row.getLong(2));
				}, memoirId);
		List<SectionRow> all = jdbc.query("SELECT * FROM memoir_section WHERE memoir_id = ?",
				(row, n) -> mapSection(row, links), memoirId);
		return ordered(all);
	}

	Optional<SectionRow> section(Long id) {
		return jdbc.query("SELECT memoir_id FROM memoir_section WHERE id = ?", (row, n) -> row.getLong(1), id)
			.stream()
			.findFirst()
			.flatMap(memoirId -> sections(memoirId).stream().filter(section -> section.id().equals(id)).findFirst());
	}

	Long insertSection(Long memoirId, Long parentId, String title, String description, boolean proposed, String user,
			Instant now) {
		Integer last = jdbc.queryForObject("""
				SELECT max(position) FROM memoir_section WHERE memoir_id = ? AND parent_id IS NOT DISTINCT FROM ?""",
				Integer.class, memoirId, parentId);
		return jdbc.queryForObject("""
				INSERT INTO memoir_section (memoir_id, parent_id, position, title, description, proposed, updated_by,
				    updated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""", Long.class, memoirId, parentId,
				last == null ? 1 : last + 1, title, description, proposed, user, ts(now));
	}

	void updateSection(Long id, String title, String description, String user, Instant now) {
		jdbc.update("UPDATE memoir_section SET title = ?, description = ?, updated_by = ?, updated_at = ? WHERE id = ?",
				title, description, user, ts(now), id);
	}

	void acceptSection(Long id) {
		jdbc.update("UPDATE memoir_section SET proposed = FALSE WHERE id = ?", id);
	}

	void deleteSection(Long id) {
		jdbc.update("DELETE FROM memoir_section WHERE id = ?", id);
	}

	void place(Long id, Long parentId, int position) {
		jdbc.update("UPDATE memoir_section SET parent_id = ?, position = ? WHERE id = ?", parentId, position, id);
	}

	/** Replaces the content; the former one, if any, is kept as a revision. */
	void setContent(Long id, String content, String origin, String user, Instant now) {
		jdbc.update("""
				INSERT INTO memoir_section_revision (section_id, content, origin, replaced_by, created_at)
				SELECT id, content, content_origin, ?, ? FROM memoir_section WHERE id = ? AND content IS NOT NULL
				    AND content IS DISTINCT FROM ?""", user, ts(now), id, content);
		jdbc.update("""
				UPDATE memoir_section SET content = ?, content_origin = ?, updated_by = ?, updated_at = ? WHERE id = ?""",
				content, content == null ? null : origin, user, ts(now), id);
	}

	/** Saves a manual content; a revision only when it replaces what someone or something else wrote. */
	void saveManual(Long id, String content, String user, Instant now) {
		jdbc.update("""
				INSERT INTO memoir_section_revision (section_id, content, origin, replaced_by, created_at)
				SELECT id, content, content_origin, ?, ? FROM memoir_section WHERE id = ? AND content IS NOT NULL
				    AND content_origin IS DISTINCT FROM 'MANUAL' AND content IS DISTINCT FROM ?""", user, ts(now), id,
				content);
		jdbc.update("""
				UPDATE memoir_section SET content = ?, content_origin = ?, updated_by = ?, updated_at = ? WHERE id = ?""",
				content, content == null ? null : "MANUAL", user, ts(now), id);
	}

	/**
	 * Writes the content only when the section has none, in one statement:
	 * a content saved meanwhile by a user is never written over.
	 * @return false when the section already had a content
	 */
	boolean fillIfEmpty(Long id, String content, String origin, String user, Instant now) {
		return jdbc.update("""
				UPDATE memoir_section SET content = ?, content_origin = ?, updated_by = ?, updated_at = ?
				WHERE id = ? AND content IS NULL""", content, origin, user, ts(now), id) == 1;
	}

	void setProposal(Long id, String proposal, String note, String user, Instant now) {
		jdbc.update("""
				UPDATE memoir_section SET proposal = ?, proposal_note = ?, updated_by = ?, updated_at = ? WHERE id = ?""",
				proposal, note, user, ts(now), id);
	}

	List<RevisionRow> revisions(Long sectionId) {
		return jdbc.query("SELECT * FROM memoir_section_revision WHERE section_id = ? ORDER BY id DESC",
				(row, n) -> new RevisionRow(row.getLong("id"), row.getString("content"), row.getString("origin"),
						row.getString("replaced_by"), row.getTimestamp("created_at").toInstant()),
				sectionId);
	}

	Optional<RevisionRow> revision(Long sectionId, Long revisionId) {
		return revisions(sectionId).stream().filter(revision -> revision.id().equals(revisionId)).findFirst();
	}

	void linkRequirements(Long sectionId, List<Long> requirementIds) {
		jdbc.update("DELETE FROM memoir_section_requirement WHERE section_id = ?", sectionId);
		for (Long requirementId : requirementIds) {
			jdbc.update("INSERT INTO memoir_section_requirement (section_id, requirement_id) VALUES (?, ?)", sectionId,
					requirementId);
		}
	}

	// Requirements

	List<RequirementRow> requirements(Long memoirId) {
		return jdbc.query("SELECT * FROM memoir_requirement WHERE memoir_id = ? ORDER BY position, id",
				(row, n) -> new RequirementRow(row.getLong("id"), row.getInt("position"), row.getString("category"),
						row.getString("text"), row.getString("weight"), (Long) row.getObject("document_id"),
						(Integer) row.getObject("page"), row.getString("quote"), row.getBoolean("verified"),
						row.getString("origin")),
				memoirId);
	}

	Long insertRequirement(Long memoirId, String category, String text, String weight, Long documentId, Integer page,
			String quote, boolean verified, String origin) {
		Integer last = jdbc.queryForObject("SELECT max(position) FROM memoir_requirement WHERE memoir_id = ?",
				Integer.class, memoirId);
		return jdbc.queryForObject("""
				INSERT INTO memoir_requirement (memoir_id, position, category, text, weight, document_id, page, quote,
				    verified, origin)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""", Long.class, memoirId,
				last == null ? 1 : last + 1, category, text, weight, documentId, page, quote, verified, origin);
	}

	void deleteRequirement(Long memoirId, Long id) {
		if (jdbc.update("DELETE FROM memoir_requirement WHERE id = ? AND memoir_id = ?", id, memoirId) == 0) {
			throw MemoirRuleException.notFound("Exigence introuvable.");
		}
	}

	/** The requirements read by the AI are replaced by a new analysis; those entered by a user stay. */
	void deleteAiRequirements(Long memoirId) {
		jdbc.update("DELETE FROM memoir_requirement WHERE memoir_id = ? AND origin = 'AI'", memoirId);
	}

	void deleteProposedSections(Long memoirId) {
		jdbc.update("DELETE FROM memoir_section WHERE memoir_id = ? AND proposed", memoirId);
	}

	// Files

	Long insertFile(Long memoirId, String fileName, String storagePath, long size, String user, Instant now) {
		return jdbc.queryForObject("""
				INSERT INTO memoir_file (memoir_id, file_name, storage_path, size_bytes, uploaded_by, uploaded_at)
				VALUES (?, ?, ?, ?, ?, ?) RETURNING id""", Long.class, memoirId, fileName, storagePath, size, user,
				ts(now));
	}

	Optional<FileRow> file(Long id) {
		return jdbc.query("SELECT * FROM memoir_file WHERE id = ?", (row, n) -> new FileRow(row.getLong("id"),
				row.getLong("memoir_id"), row.getString("file_name"), row.getString("storage_path")), id)
			.stream()
			.findFirst();
	}

	List<String> filePaths(Long memoirId) {
		return jdbc.queryForList("SELECT storage_path FROM memoir_file WHERE memoir_id = ?", String.class, memoirId);
	}

	// Jobs

	/** @throws MemoirRuleException when a work of the AI is already running on the memoir */
	Long startJob(Long memoirId, String kind, int totalSteps, List<Long> sectionIds, String user, Instant now) {
		try {
			return jdbc.queryForObject("""
					INSERT INTO memoir_job (memoir_id, kind, status, total_steps, section_ids, started_by, started_at)
					VALUES (?, ?, 'RUNNING', ?, CAST(? AS bigint[]), ?, ?) RETURNING id""", Long.class, memoirId, kind,
					totalSteps, sectionIds.isEmpty() ? null : sectionIds.toArray(Long[]::new), user, ts(now));
		}
		catch (DuplicateKeyException ex) {
			throw MemoirRuleException.conflict("L'IA travaille déjà sur ce mémoire : attendez la fin ou arrêtez-la.");
		}
	}

	Optional<JobRow> lastJob(Long memoirId) {
		return jdbc.query("SELECT * FROM memoir_job WHERE memoir_id = ? ORDER BY id DESC LIMIT 1", MemoirStore::mapJob,
				memoirId).stream().findFirst();
	}

	/** The sections a work was asked for, empty for every section without text. */
	List<Long> jobSections(Long jobId) {
		return jdbc.queryForList("SELECT unnest(section_ids) FROM memoir_job WHERE id = ?", Long.class, jobId);
	}

	/** The last work on each memoir, when this person started it and it runs or ended since the given time. */
	List<AiWork> works(String user, Instant since) {
		return jdbc.query("""
				SELECT * FROM (
				    SELECT DISTINCT ON (j.memoir_id) j.*, m.title FROM memoir_job j JOIN memoir m ON m.id = j.memoir_id
				    ORDER BY j.memoir_id, j.id DESC) last
				WHERE started_by = ? AND (status = 'RUNNING' OR (status IN ('DONE', 'FAILED') AND finished_at >= ?))
				ORDER BY id""", (row, n) -> {
			boolean writing = "WRITING".equals(row.getString("kind"));
			AiWork.State state = AiWork.State.valueOf(row.getString("status"));
			String page = "/memoirs/" + row.getLong("memoir_id");
			boolean failed = state == AiWork.State.FAILED;
			return new AiWork("memoir-" + row.getLong("id"), writing ? "MEMOIR_SECTION" : "MEMOIR_ANALYSIS", state,
					row.getString("title"), page, row.getTimestamp("started_at").toInstant(),
					writing ? row.getInt("done_steps") : null, writing ? row.getInt("total_steps") : null,
					failed ? row.getString("message") : null, failed ? "/api" + page + "/job/resumption" : null);
		}, user, ts(since));
	}

	void progress(Long jobId, Long sectionId, int doneSteps) {
		jdbc.update("UPDATE memoir_job SET current_section_id = ?, done_steps = ? WHERE id = ?", sectionId, doneSteps,
				jobId);
	}

	boolean cancelRequested(Long jobId) {
		return Boolean.TRUE.equals(
				jdbc.queryForObject("SELECT cancel_requested FROM memoir_job WHERE id = ?", Boolean.class, jobId));
	}

	boolean requestCancel(Long memoirId) {
		return jdbc.update("UPDATE memoir_job SET cancel_requested = TRUE WHERE memoir_id = ? AND status = 'RUNNING'",
				memoirId) > 0;
	}

	void finishJob(Long jobId, String status, String message, Instant now) {
		jdbc.update("""
				UPDATE memoir_job SET status = ?, message = ?, current_section_id = NULL, finished_at = ? WHERE id = ?""",
				status, message, ts(now), jobId);
	}

	/** Works left running by a stop of the application. */
	int interruptRunningJobs(Instant now) {
		return jdbc.update("""
				UPDATE memoir_job SET status = 'FAILED', message = 'Interrompu par un redémarrage du serveur.',
				    finished_at = ? WHERE status = 'RUNNING'""", ts(now));
	}

	// Library

	private static final String LIBRARY = """
			SELECT id, title, written_on, context, market_type, activity_code, use_for_ai, file_name, size_bytes,
			    coalesce(length(text), 0) AS text_chars, uploaded_by, uploaded_at FROM memoir_library
			""";

	List<LibraryRow> library() {
		return jdbc.query(LIBRARY + " ORDER BY written_on DESC NULLS LAST, id DESC", MemoirStore::mapLibrary);
	}

	Optional<LibraryRow> libraryEntry(Long id) {
		return jdbc.query(LIBRARY + " WHERE id = ?", MemoirStore::mapLibrary, id).stream().findFirst();
	}

	Long insertLibrary(String title, LocalDate writtenOn, String context, String marketType, String activityCode,
			boolean useForAi, String fileName, String storagePath, long size, String text, String user, Instant now) {
		return jdbc.queryForObject("""
				INSERT INTO memoir_library (title, written_on, context, market_type, activity_code, use_for_ai,
				    file_name, storage_path, size_bytes, text, uploaded_by, uploaded_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id""", Long.class, title, writtenOn, context,
				marketType, activityCode, useForAi, fileName, storagePath, size, text, user, ts(now));
	}

	void updateLibrary(Long id, String title, LocalDate writtenOn, String context, String marketType,
			String activityCode, boolean useForAi) {
		jdbc.update("""
				UPDATE memoir_library SET title = ?, written_on = ?, context = ?, market_type = ?, activity_code = ?,
				    use_for_ai = ? WHERE id = ?""", title, writtenOn, context, marketType, activityCode, useForAi, id);
	}

	Optional<String> libraryPath(Long id) {
		return jdbc.queryForList("SELECT storage_path FROM memoir_library WHERE id = ?", String.class, id)
			.stream()
			.findFirst();
	}

	void deleteLibrary(Long id) {
		jdbc.update("DELETE FROM memoir_library WHERE id = ?", id);
	}

	/**
	 * Excerpts of the former memoirs chosen for the AI: first the memoir made
	 * for the mounting system chosen for the tender (« Fix Evo Tilt »), then
	 * those of its domains (a PV memoir for a PV tender), then the most recent.
	 * @param tenderId the tender of the memoir written, or null
	 */
	List<String> libraryExcerpts(int count, int length, Long tenderId) {
		record Candidate(String excerpt, String described, boolean sameDomain) {
		}
		List<Candidate> candidates = jdbc.query("""
				SELECT title || coalesce(' (' || context || ')', '') || E'\\n' || left(text, ?) AS excerpt,
				       title || ' ' || coalesce(context, '') AS described,
				       EXISTS (SELECT 1 FROM tender t WHERE t.id = ? AND memoir_library.activity_code = ANY (t.activities))
				           AS same_domain
				FROM memoir_library WHERE use_for_ai AND text IS NOT NULL
				ORDER BY written_on DESC NULLS LAST, id DESC""",
				(row, n) -> new Candidate(row.getString("excerpt"), plain(row.getString("described")),
						row.getBoolean("same_domain")),
				length, tenderId);
		List<List<String>> mountings = jdbc.queryForList("""
				SELECT s.reference FROM tender_equipment e JOIN equipment_sheet s ON s.id = e.sheet_id
				WHERE e.tender_id = ? AND s.category = 'MOUNTING'""", String.class, tenderId)
			.stream()
			.map(MemoirStore::pairs)
			.toList();
		// The use of the energy chosen, as the template memoirs say it: « revente du surplus ».
		String valorisation = jdbc.queryForList("SELECT valorisation FROM technical_choice WHERE tender_id = ?", String.class,
				tenderId).stream().filter(java.util.Objects::nonNull).findFirst().map(VALORISATION_WORDS::get).orElse(null);
		return candidates.stream()
			.sorted(java.util.Comparator.comparingInt((Candidate candidate) -> {
				boolean sameMounting = mountings.stream().anyMatch((pairs) -> pairs.stream().anyMatch(candidate.described()::contains));
				boolean sameValorisation = valorisation != null && candidate.described().contains(valorisation);
				return (sameMounting ? 2 : 0) + (sameValorisation ? 2 : 0) + (candidate.sameDomain() ? 1 : 0);
			}).reversed())
			.limit(count)
			.map(Candidate::excerpt)
			.toList();
	}

	/** A former memoir of the library, as a user chooses it. */
	public record LibraryChoice(Long id, String title, String context) {
	}

	/** The former memoirs that may be chosen as models of writing, the latest first. */
	List<LibraryChoice> libraryChoices() {
		return jdbc.query("""
				SELECT id, title, context FROM memoir_library WHERE text IS NOT NULL
				ORDER BY written_on DESC NULLS LAST, id DESC""",
				(row, n) -> new LibraryChoice(row.getLong("id"), row.getString("title"), row.getString("context")));
	}

	/** The models of writing chosen for a memoir, still in the library, in the order chosen. */
	List<Long> styleReferences(Long memoirId) {
		return jdbc.queryForList("""
				SELECT l.id FROM memoir m, unnest(m.style_references) WITH ORDINALITY AS r(id, position)
				JOIN memoir_library l ON l.id = r.id WHERE m.id = ? ORDER BY r.position""", Long.class, memoirId);
	}

	void setStyleReferences(Long memoirId, List<Long> libraryIds) {
		jdbc.update("UPDATE memoir SET style_references = CAST(? AS bigint[]) WHERE id = ?", libraryIds.toArray(Long[]::new),
				memoirId);
	}

	/**
	 * The passages of the models of writing near what a section is about: the
	 * place where its title is written in the body (its last mention, the first
	 * being the table of contents), else where the part its reading note finds
	 * nearest begins, else the text after its beginning.
	 */
	List<String> styleExcerpts(Long memoirId, String sectionTitle, String description, int length) {
		String wanted = plain(sectionTitle == null ? "" : sectionTitle).strip();
		return jdbc.query("""
				SELECT l.title, l.text, l.digest FROM memoir m, unnest(m.style_references) WITH ORDINALITY AS r(id, position)
				JOIN memoir_library l ON l.id = r.id WHERE m.id = ? AND l.text IS NOT NULL ORDER BY r.position""",
				(row, n) -> {
					String text = row.getString("text");
					String flat = plain(text);
					int at = wanted.length() < 6 ? -1 : flat.lastIndexOf(wanted);
					String near = at >= 0 ? null : MemoirGuides.nearestTitle(row.getString("digest"), sectionTitle, description);
					String other = near == null ? "" : plain(near).strip();
					if (other.length() >= 6) {
						at = flat.lastIndexOf(other);
					}
					// shortcut: the place in the plain text, brought back in proportion; close enough for a passage.
					int start = at >= 0 ? (int) ((long) at * text.length() / Math.max(1, flat.length())) : text.length() / 5;
					int end = Math.min(text.length(), start + length);
					return row.getString("title") + "\n" + text.substring(start, end);
				}, memoirId);
	}

	/**
	 * The equipment chosen for a tender, as the equipment table says it:
	 * « Onduleur : Huawei SUN2000-50KTL-M3 »; none without tender.
	 */
	List<String> equipment(Long tenderId) {
		if (tenderId == null) {
			return List.of();
		}
		return jdbc.query("""
				SELECT s.category, s.brand, s.reference FROM tender_equipment e JOIN equipment_sheet s ON s.id = e.sheet_id
				WHERE e.tender_id = ? ORDER BY s.category, s.reference""",
				(row, n) -> eu.gpefrance.tenders.equipment.EquipmentService.TABLE_LABELS.get(row.getString("category")) + " : "
						+ eu.gpefrance.tenders.equipment.EquipmentService.name(row.getString("brand"), row.getString("reference")),
				tenderId);
	}

	/** A value read by the analysis of the file (its summary sheet), where it was read. */
	record ReadField(String key, String value, Long documentId, Integer page, String quote, boolean verified) {
	}

	/**
	 * The values of the given fields read by the latest analysis of the file of
	 * a tender, as corrected by a user and without those rejected; empty when
	 * the file was not analysed.
	 */
	List<ReadField> analysedFields(Long tenderId, List<String> keys) {
		if (tenderId == null) {
			return List.of();
		}
		return jdbc.query("""
				SELECT f.field_key, coalesce(f.corrected_value, f.value) AS value, f.document_id, f.page_number, f.quote, f.state
				FROM extracted_field f
				WHERE f.analysis_id = (SELECT max(a.id) FROM analysis a JOIN dossier d ON d.id = a.dossier_id
				                       WHERE d.tender_id = ? AND a.kind = 'DCE_SUMMARY' AND a.status = 'DONE')
				  AND f.field_key = ANY (CAST(? AS text[])) AND coalesce(f.corrected_value, f.value) IS NOT NULL
				  AND coalesce(f.decision, '') <> 'REJECTED'
				ORDER BY array_position(CAST(? AS text[]), CAST(f.field_key AS text)), f.id""",
				(row, n) -> new ReadField(row.getString("field_key"), row.getString("value"),
						(Long) row.getObject("document_id"), (Integer) row.getObject("page_number"), row.getString("quote"),
						"VERIFIED".equals(row.getString("state"))),
				tenderId, keys.toArray(String[]::new), keys.toArray(String[]::new));
	}

	/** Whether the file of a tender has a finished analysis. */
	boolean analysed(Long tenderId) {
		return tenderId != null && Boolean.TRUE.equals(jdbc.queryForObject("""
				SELECT EXISTS (SELECT 1 FROM analysis a JOIN dossier d ON d.id = a.dossier_id
				               WHERE d.tender_id = ? AND a.kind = 'DCE_SUMMARY' AND a.status = 'DONE')""", Boolean.class,
				tenderId));
	}

	/** The words that tell each use of the energy in a memoir, without accents. */
	private static final Map<String, String> VALORISATION_WORDS = Map.of("SELF_TOTAL", "autoconsommation totale",
			"SELF_SURPLUS", "revente du surplus", "RESALE_TOTAL", "revente totale");

	/** Two words side by side in a reference: « helios b2 », « fix evo »; enough to know a system. */
	static List<String> pairs(String reference) {
		List<String> words = java.util.Arrays.stream(plain(reference).split("[^a-z0-9]+")).filter((word) -> !word.isEmpty()).toList();
		List<String> pairs = new ArrayList<>();
		for (int i = 0; i + 1 < words.size(); i++) {
			if (words.get(i).length() + words.get(i + 1).length() >= 5) {
				pairs.add(words.get(i) + " " + words.get(i + 1));
			}
		}
		return pairs;
	}

	private static String plain(String text) {
		return java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
			.replaceAll("\\p{M}", "")
			.toLowerCase(java.util.Locale.ROOT)
			.replaceAll("[^a-z0-9]+", " ");
	}

	// Mapping

	/** Reading order: each part followed by its sub-parts, numbered. */
	private static List<SectionRow> ordered(List<SectionRow> all) {
		Map<Long, List<SectionRow>> children = new HashMap<>();
		for (SectionRow section : all) {
			children.computeIfAbsent(section.parentId(), id -> new ArrayList<>()).add(section);
		}
		children.values().forEach(list -> list.sort(Comparator.comparingInt(SectionRow::position)
			.thenComparing(SectionRow::id)));
		List<SectionRow> ordered = new ArrayList<>();
		walk(children, null, 1, "", ordered);
		return List.copyOf(ordered);
	}

	private static void walk(Map<Long, List<SectionRow>> children, Long parentId, int level, String prefix,
			List<SectionRow> ordered) {
		int index = 0;
		for (SectionRow section : children.getOrDefault(parentId, List.of())) {
			String number = section.proposed() ? "" : prefix + (++index);
			ordered.add(new SectionRow(section.id(), section.memoirId(), section.parentId(), section.position(), level,
					number, section.title(), section.description(), section.proposed(), section.content(),
					section.contentOrigin(), section.proposal(), section.proposalNote(), section.requirementIds(),
					section.updatedBy(), section.updatedAt()));
			walk(children, section.id(), level + 1, number.isEmpty() ? prefix : number + ".", ordered);
		}
	}

	private static MemoirRow mapMemoir(ResultSet row, int n) throws SQLException {
		Timestamp validated = row.getTimestamp("outline_validated_at");
		return new MemoirRow(row.getLong("id"), (Long) row.getObject("tender_id"), row.getString("tender_title"),
				row.getString("lot_number"), row.getString("title"), MemoirStatus.valueOf(row.getString("status")),
				row.getString("outline_validated_by"), validated == null ? null : validated.toInstant(),
				row.getString("created_by"), row.getTimestamp("created_at").toInstant(), row.getString("updated_by"),
				row.getTimestamp("updated_at").toInstant(), row.getInt("sections"), row.getInt("written"));
	}

	private static SectionRow mapSection(ResultSet row, Map<Long, List<Long>> links) throws SQLException {
		Long id = row.getLong("id");
		return new SectionRow(id, row.getLong("memoir_id"), (Long) row.getObject("parent_id"), row.getInt("position"),
				0, "", row.getString("title"), row.getString("description"), row.getBoolean("proposed"),
				row.getString("content"), row.getString("content_origin"), row.getString("proposal"),
				row.getString("proposal_note"), links.getOrDefault(id, List.of()), row.getString("updated_by"),
				row.getTimestamp("updated_at").toInstant());
	}

	private static JobRow mapJob(ResultSet row, int n) throws SQLException {
		Timestamp finished = row.getTimestamp("finished_at");
		return new JobRow(row.getLong("id"), row.getString("kind"), row.getString("status"),
				(Long) row.getObject("current_section_id"), row.getInt("done_steps"), row.getInt("total_steps"),
				row.getBoolean("cancel_requested"), row.getString("message"), row.getString("started_by"),
				row.getTimestamp("started_at").toInstant(), finished == null ? null : finished.toInstant());
	}

	private static LibraryRow mapLibrary(ResultSet row, int n) throws SQLException {
		java.sql.Date written = row.getDate("written_on");
		return new LibraryRow(row.getLong("id"), row.getString("title"), written == null ? null : written.toLocalDate(),
				row.getString("context"), row.getString("market_type"), row.getString("activity_code"),
				row.getBoolean("use_for_ai"), row.getString("file_name"), row.getLong("size_bytes"),
				row.getInt("text_chars"), row.getString("uploaded_by"), row.getTimestamp("uploaded_at").toInstant());
	}

	private static Timestamp ts(Instant instant) {
		return Timestamp.from(instant);
	}


}
