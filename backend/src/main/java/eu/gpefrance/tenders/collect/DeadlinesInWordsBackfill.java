package eu.gpefrance.tenders.collect;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Applies to the tenders the deadlines put off that their stored
 * rectifications only say in words. Those that say none are read again at
 * each start, a few hundred short texts; the notices collected since are read
 * by the collection.
 */
@Component
class DeadlinesInWordsBackfill {

	private static final Logger log = LoggerFactory.getLogger(DeadlinesInWordsBackfill.class);

	private final JdbcTemplate jdbc;

	private final NormalizationService normalization;

	DeadlinesInWordsBackfill(JdbcTemplate jdbc, NormalizationService normalization) {
		this.jdbc = jdbc;
		this.normalization = normalization;
	}

	@EventListener(ApplicationReadyEvent.class)
	void readStoredRectifications() {
		List<Long> ids = jdbc.queryForList("""
				SELECT raw_notice_id FROM tender_notice
				WHERE kind = 'RECTIFICATION' AND deadline IS NULL AND details ~ '20[0-9]{2}'
				ORDER BY published_at, id""", Long.class);
		int read = 0;
		for (Long id : ids) {
			try {
				read += normalization.applyDeadlineRead(id) ? 1 : 0;
			}
			catch (RuntimeException ex) {
				log.warn("Rectification {} could not be read again", id, ex);
			}
		}
		if (read > 0) {
			log.info("{} of {} stored rectifications give a deadline in words", read, ids.size());
		}
	}

}
