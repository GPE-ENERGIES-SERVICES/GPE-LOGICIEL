package eu.gpefrance.tenders.estimate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import eu.gpefrance.tenders.analysis.DceAnalysisDone;
import eu.gpefrance.tenders.document.DocumentPageRepository;
import eu.gpefrance.tenders.document.OurLots;
import eu.gpefrance.tenders.document.PieceType;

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

	private final DocumentPageRepository pages;

	EstimateFromAnalysis(EstimateService estimates, EstimateImportService imports, JdbcTemplate jdbc,
			DocumentPageRepository pages) {
		this.estimates = estimates;
		this.imports = imports;
		this.jdbc = jdbc;
		this.pages = pages;
	}

	record Dpgf(Long id, String fileName) {
	}

	/**
	 * One estimate by lot of ours, each with its own schedules: those of other trades are not priced.
	 * @return the schedules by number of lot in the notice, those of no known lot under ""
	 */
	static Map<String, List<Long>> byLot(List<Dpgf> dpgf, OurLots lots) {
		Map<String, List<Long>> estimates = new LinkedHashMap<>();
		for (Dpgf document : dpgf) {
			if (lots.tradeOf(document.fileName(), PieceType.DPGF) != OurLots.Trade.OTHER) {
				estimates.computeIfAbsent(Objects.requireNonNullElse(lots.noticeNumber(document.fileName()), ""),
						key -> new ArrayList<>())
					.add(document.id());
			}
		}
		return estimates;
	}

	@EventListener
	public void onAnalysisDone(DceAnalysisDone done) {
		try {
			if (!estimates.ofTender(done.tenderId()).isEmpty()) {
				return;
			}
			List<Dpgf> dpgf = jdbc.query("""
					SELECT d.id, d.file_name FROM document d JOIN analysis a ON a.dossier_id = d.dossier_id
					WHERE a.id = ? AND d.piece_type = 'DPGF' ORDER BY d.id""",
					(row, n) -> new Dpgf(row.getLong("id"), row.getString("file_name")), done.analysisId());
			if (dpgf.isEmpty()) {
				return;
			}
			Long dossierId = jdbc.queryForObject("SELECT dossier_id FROM analysis WHERE id = ?", Long.class,
					done.analysisId());
			List<String> names = jdbc.queryForList("SELECT file_name FROM document WHERE dossier_id = ?", String.class,
					dossierId);
			byLot(dpgf, OurLots.of(pages, dossierId, names, dpgf.stream().map(Dpgf::fileName).toList())).forEach((lot, documents) -> {
				Long estimateId = estimates
					.create(done.tenderId(), new EstimateRequest(lot.isEmpty() ? null : lot, null, null, null), USER)
					.id();
				for (Long documentId : documents) {
					try {
						imports.importDocument(estimateId, documentId, USER);
					}
					catch (RuntimeException ex) {
						// A DPGF without recognised columns stays to import by hand from the page.
						log.info("DPGF {} of tender {} not imported: {}", documentId, done.tenderId(), ex.getMessage());
					}
				}
			});
		}
		catch (RuntimeException ex) {
			// The analysis stays done: the estimate can be started from the page.
			log.warn("Estimate of tender {} not started from the analysis: {}", done.tenderId(),
					ex.getClass().getSimpleName());
		}
	}

}
