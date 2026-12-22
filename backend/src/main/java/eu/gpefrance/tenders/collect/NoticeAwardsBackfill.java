package eu.gpefrance.tenders.collect;

import java.time.Clock;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import eu.gpefrance.tenders.tender.AwardService;
import eu.gpefrance.tenders.tender.TenderNoticeRepository;

/**
 * The award notices collected before their winners were read: read once
 * again from the stored notices, never fetched again, while no result comes
 * from a notice yet. The notices collected since are read by the collection.
 */
@Component
class NoticeAwardsBackfill {

	private static final Logger log = LoggerFactory.getLogger(NoticeAwardsBackfill.class);

	private final JdbcTemplate jdbc;

	private final RawNoticeRepository rawNotices;

	private final TenderNoticeRepository tenderNotices;

	private final NormalizationService normalization;

	private final AwardService awards;

	private final TransactionTemplate transaction;

	private final Clock clock;

	NoticeAwardsBackfill(JdbcTemplate jdbc, RawNoticeRepository rawNotices, TenderNoticeRepository tenderNotices,
			NormalizationService normalization, AwardService awards, TransactionTemplate transaction, Clock clock) {
		this.jdbc = jdbc;
		this.rawNotices = rawNotices;
		this.tenderNotices = tenderNotices;
		this.normalization = normalization;
		this.awards = awards;
		this.transaction = transaction;
		this.clock = clock;
	}

	@EventListener(ApplicationReadyEvent.class)
	void readStoredAwardNotices() {
		Integer done = jdbc.queryForObject("SELECT count(*) FROM tender_award WHERE source = 'NOTICE'", Integer.class);
		if (done != null && done > 0) {
			return;
		}
		List<Long> ids = jdbc.queryForList(
				"SELECT raw_notice_id FROM tender_notice WHERE kind = 'AWARD' ORDER BY published_at, id", Long.class);
		int read = 0;
		for (Long id : ids) {
			try {
				Boolean recorded = transaction.execute(status -> {
					RawNotice raw = rawNotices.findById(id).orElseThrow();
					SourceNotice parsed = normalization.read(raw);
					if (parsed.awards().isEmpty()) {
						return false;
					}
					var tender = tenderNotices.findByRawNoticeId(id).orElseThrow().getTender();
					awards.recordFromNotice(tender, parsed.awards(), parsed.details().publishedAt(), clock.instant());
					return true;
				});
				read += Boolean.TRUE.equals(recorded) ? 1 : 0;
			}
			catch (RuntimeException ex) {
				log.warn("Award notice {} could not be read", id, ex);
			}
		}
		log.info("{} of {} stored award notices give their winner", read, ids.size());
	}

}
