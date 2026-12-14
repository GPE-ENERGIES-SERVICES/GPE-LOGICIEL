package eu.gpefrance.tenders.estimate;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import eu.gpefrance.tenders.analysis.DceAnalysisDone;

/**
 * The first step of the costing, once the DCE is analysed: a draft with the
 * lines of its DPGF, read by code, without the AI. Only for a tender not yet
 * costed: an estimate started by a user is never touched.
 */
@Component
class EstimateFromAnalysis {

	private static final Logger log = LoggerFactory.getLogger(EstimateFromAnalysis.class);

	private static final String USER = "Analyse IA";

	private final EstimateService estimates;

	private final EstimateImportService imports;

	private final JdbcTemplate jdbc;

	EstimateFromAnalysis(EstimateService estimates, EstimateImportService imports, JdbcTemplate jdbc) {
		this.estimates = estimates;
		this.imports = imports;
		this.jdbc = jdbc;
	}

	@EventListener
	public void onAnalysisDone(DceAnalysisDone done) {
		try {
			if (!estimates.ofTender(done.tenderId()).isEmpty()) {
				return;
			}
			List<Long> dpgf = jdbc.queryForList("""
					SELECT d.id FROM document d JOIN analysis a ON a.dossier_id = d.dossier_id
					WHERE a.id = ? AND d.piece_type = 'DPGF' ORDER BY d.id""", Long.class, done.analysisId());
			if (dpgf.isEmpty()) {
				return;
			}
			Long estimateId = estimates.create(done.tenderId(), new EstimateRequest(null, null, null, null), USER).id();
			for (Long documentId : dpgf) {
				try {
					imports.importDocument(estimateId, documentId, USER);
				}
				catch (RuntimeException ex) {
					// A DPGF without recognised columns stays to import by hand from the page.
					log.info("DPGF {} of tender {} not imported: {}", documentId, done.tenderId(), ex.getMessage());
				}
			}
		}
		catch (RuntimeException ex) {
			// The analysis stays done: the estimate can be started from the page.
			log.warn("Estimate of tender {} not started from the analysis: {}", done.tenderId(),
					ex.getClass().getSimpleName());
		}
	}

}
