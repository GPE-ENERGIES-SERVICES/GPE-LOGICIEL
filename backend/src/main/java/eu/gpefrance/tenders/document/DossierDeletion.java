package eu.gpefrance.tenders.document;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

/**
 * A consultation file deposited by mistake taken away: its documents, their
 * pages, its analyses and its files. What users built from it stays: the
 * estimates keep their lines, the technical choices their values.
 */
@Service
public class DossierDeletion {

	private static final Logger log = LoggerFactory.getLogger(DossierDeletion.class);

	private final JdbcTemplate jdbc;

	private final TransactionTemplate transaction;

	private final FileStorage storage;

	DossierDeletion(JdbcTemplate jdbc, TransactionTemplate transaction, FileStorage storage) {
		this.jdbc = jdbc;
		this.transaction = transaction;
		this.storage = storage;
	}

	public void delete(Long dossierId, String user) {
		Map<String, Object> dossier = transaction.execute(status -> {
			List<Map<String, Object>> found = jdbc.queryForList(
					"SELECT tender_id, version, status FROM dossier WHERE id = ? FOR UPDATE", dossierId);
			if (found.isEmpty()) {
				throw new ResponseStatusException(HttpStatus.NOT_FOUND, "DCE introuvable.");
			}
			if ("PROCESSING".equals(found.getFirst().get("status")) || count("""
					SELECT count(*) FROM analysis WHERE dossier_id = ? AND status = 'PROCESSING'""", dossierId) > 0) {
				throw new ResponseStatusException(HttpStatus.CONFLICT,
						"Ce DCE est en cours de lecture ou d'analyse : attendez la fin pour le supprimer.");
			}
			if (count("""
					SELECT count(*) FROM response_form f JOIN document d ON d.id = f.document_id
					WHERE d.dossier_id = ?""", dossierId) > 0) {
				throw new ResponseStatusException(HttpStatus.CONFLICT,
						"Un formulaire de réponse est rempli à partir de ce DCE : il ne peut pas être supprimé.");
			}
			String analyses = "SELECT id FROM analysis WHERE dossier_id = ?";
			String documents = "SELECT id FROM document WHERE dossier_id = ?";
			jdbc.update("DELETE FROM extracted_field WHERE analysis_id IN (" + analyses + ")", dossierId);
			jdbc.update("UPDATE extracted_field SET document_id = NULL WHERE document_id IN (" + documents + ")",
					dossierId);
			jdbc.update("DELETE FROM analysis_document WHERE analysis_id IN (" + analyses + ") OR document_id IN ("
					+ documents + ")", dossierId, dossierId);
			jdbc.update("DELETE FROM analysis WHERE dossier_id = ?", dossierId);
			jdbc.update("DELETE FROM document_page WHERE document_id IN (" + documents + ")", dossierId);
			jdbc.update("DELETE FROM document WHERE dossier_id = ?", dossierId);
			jdbc.update("DELETE FROM dossier WHERE id = ?", dossierId);
			return found.getFirst();
		});
		// The files go once the rows are gone: a failure leaves files without rows, never rows without files.
		deleteQuietly(storage.resolve("tenders/" + dossier.get("tender_id") + "/v" + dossier.get("version")));
		log.info("Dossier {} (tender {}, version {}) deleted by {}", dossierId, dossier.get("tender_id"),
				dossier.get("version"), user);
	}

	private long count(String sql, Long dossierId) {
		Long count = jdbc.queryForObject(sql, Long.class, dossierId);
		return count == null ? 0 : count;
	}

	private static void deleteQuietly(Path directory) {
		if (!Files.exists(directory)) {
			return;
		}
		try (var paths = Files.walk(directory)) {
			paths.sorted(Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
		}
		catch (IOException ex) {
			log.warn("Files of a deleted dossier left in {}", directory);
		}
	}

}
