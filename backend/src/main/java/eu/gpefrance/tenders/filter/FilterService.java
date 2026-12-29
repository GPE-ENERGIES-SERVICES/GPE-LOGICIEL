package eu.gpefrance.tenders.filter;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import eu.gpefrance.tenders.tender.Tender;
import eu.gpefrance.tenders.tender.TenderNotFoundException;
import eu.gpefrance.tenders.tender.TenderRepository;
import eu.gpefrance.tenders.tender.TenderStatus;

/**
 * Applies the company's criteria to the tenders and records the reason.
 */
@Service
public class FilterService {

	private static final Logger log = LoggerFactory.getLogger(FilterService.class);

	private static final int BATCH_SIZE = 200;

	private final TenderRepository tenders;

	private final FilterCriteriaRepository criteriaRepository;

	private final TransactionTemplate transaction;

	private final Clock clock;

	public FilterService(TenderRepository tenders, FilterCriteriaRepository criteriaRepository,
			TransactionTemplate transaction, Clock clock) {
		this.tenders = tenders;
		this.criteriaRepository = criteriaRepository;
		this.transaction = transaction;
		this.clock = clock;
	}

	/**
	 * Filters the new tenders and those changed by a notice since they were
	 * filtered.
	 * @return the number of tenders filtered
	 */
	public synchronized int filterPending() {
		int filtered = 0;
		int batch;
		do {
			Integer count = transaction.execute(status -> {
				List<Tender> pending = tenders.findToFilter(PageRequest.of(0, BATCH_SIZE));
				apply(pending);
				return pending.size();
			});
			batch = count == null ? 0 : count;
			filtered += batch;
		}
		while (batch > 0);
		if (filtered > 0) {
			log.info("{} tenders filtered", filtered);
		}
		return filtered;
	}

	/**
	 * Filters every tender again, after the criteria changed.
	 * @return the number of tenders filtered
	 */
	public synchronized int filterAll() {
		int filtered = 0;
		long lastId = 0;
		while (true) {
			long after = lastId;
			List<Long> ids = transaction.execute(status -> {
				List<Tender> page = tenders.findByIdGreaterThanOrderById(after, PageRequest.of(0, BATCH_SIZE));
				apply(page);
				return page.stream().map(Tender::getId).toList();
			});
			if (ids == null || ids.isEmpty()) {
				break;
			}
			filtered += ids.size();
			lastId = ids.getLast();
		}
		log.info("{} tenders filtered with the new criteria", filtered);
		return filtered;
	}

	/**
	 * @param kept open tenders kept with the criteria in force
	 * @param after open tenders that would be kept
	 * @param added among them, those left out today
	 * @param removed kept today, that would be left out
	 */
	public record Preview(int kept, int after, int added, int removed) {
	}

	/** What other criteria would change among the open tenders; nothing is saved. */
	public Preview preview(FilterCriteriaRequest request) {
		FilterCriteria current = criteriaRepository.getCurrent();
		FilterCriteria wanted = new FilterCriteria();
		fill(wanted, request, null);
		Instant now = clock.instant();
		int kept = 0;
		int added = 0;
		int removed = 0;
		long lastId = 0;
		while (true) {
			long after = lastId;
			// Rolled back: the tenders are only read.
			int[] page = transaction.execute(status -> {
				status.setRollbackOnly();
				int[] counts = new int[4];
				for (Tender tender : tenders.findByStatusAndIdGreaterThanOrderById(TenderStatus.ACTIVE, after,
						PageRequest.of(0, BATCH_SIZE))) {
					counts[3] = Math.toIntExact(tender.getId());
					boolean manual = Tender.MANUAL_SOURCE.equals(tender.getSource());
					boolean before = manual || TenderFilter.apply(tender, current, now).retained();
					boolean then = manual || TenderFilter.apply(tender, wanted, now).retained();
					counts[0] += before ? 1 : 0;
					counts[1] += then && !before ? 1 : 0;
					counts[2] += before && !then ? 1 : 0;
				}
				return counts;
			});
			if (page[3] == 0) {
				return new Preview(kept, kept + added - removed, added, removed);
			}
			kept += page[0];
			added += page[1];
			removed += page[2];
			lastId = page[3];
		}
	}

	private void fill(FilterCriteria criteria, FilterCriteriaRequest request, String updatedBy) {
		criteria.replace(request.cleanDepartments(), request.marketTypes().stream().distinct().toList(),
				request.minDaysBeforeDeadline(), request.cleanCpvPrefixes(), request.cleanKeywords(),
				request.cleanExcludedKeywords(), request.minAmount(), request.maxAmount(), updatedBy, clock.instant());
		criteria.requireActivities(request.cleanActivities());
	}

	public FilterCriteria replaceCriteria(FilterCriteriaRequest request, String updatedBy) {
		return transaction.execute(status -> {
			FilterCriteria criteria = criteriaRepository.getCurrent();
			fill(criteria, request, updatedBy);
			return criteria;
		});
	}

	/**
	 * Gives a tender the domains chosen by a user and filters it again at once:
	 * a tender left out may come back among the new ones.
	 */
	public void classifyByHand(Long tenderId, List<String> domains) {
		transaction.executeWithoutResult(status -> {
			Tender tender = tenders.findById(tenderId).orElseThrow(() -> new TenderNotFoundException(tenderId));
			tender.classifyByHand(domains);
			if (!Tender.MANUAL_SOURCE.equals(tender.getSource())) {
				FilterResult result = TenderFilter.apply(tender, criteriaRepository.getCurrent(), clock.instant());
				tender.applyFilter(result.retained(), result.reason(), clock.instant());
			}
		});
	}

	private void apply(List<Tender> batch) {
		FilterCriteria criteria = criteriaRepository.getCurrent();
		Instant now = clock.instant();
		for (Tender tender : batch) {
			if (Tender.MANUAL_SOURCE.equals(tender.getSource())) {
				continue;
			}
			tender.classifyByRules(DomainRules.of(tender));
			FilterResult result = TenderFilter.apply(tender, criteria, now);
			tender.applyFilter(result.retained(), result.reason(), now);
		}
	}

}
