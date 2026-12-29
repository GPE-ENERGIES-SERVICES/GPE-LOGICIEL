package eu.gpefrance.tenders.company;

import java.util.List;
import java.util.Map;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reads once, at the start, the dates of the files stored before they were
 * read at their upload.
 */
@Component
class ExpiryBackfill {

	private final CompanyDocumentRepository documents;

	private final CompanyCertificationRepository certifications;

	private final EmployeeCredentialRepository credentials;

	private final CompanyFiles files;

	private final ExpiryReader reader;

	private final TransactionTemplate transaction;

	ExpiryBackfill(CompanyDocumentRepository documents, CompanyCertificationRepository certifications,
			EmployeeCredentialRepository credentials, CompanyFiles files, ExpiryReader reader,
			TransactionTemplate transaction) {
		this.documents = documents;
		this.certifications = certifications;
		this.credentials = credentials;
		this.files = files;
		this.reader = reader;
		this.transaction = transaction;
	}

	@EventListener(ApplicationReadyEvent.class)
	void start() {
		Thread.ofVirtual().name("company-dates").start(this::readAll);
	}

	void readAll() {
		readAll(documents, FileOwner.DOCUMENT);
		readAll(certifications, FileOwner.CERTIFICATION);
		readAll(credentials, FileOwner.CREDENTIAL);
	}

	private <E extends DatedRecord<?>> void readAll(JpaRepository<E, Long> records, FileOwner owner) {
		Map<Long, List<CompanyFiles.FileResponse>> attached = files.byOwner(owner);
		for (E record : records.findAll()) {
			List<CompanyFiles.FileResponse> own = attached.get(record.getId());
			if (record.areDatesRead() || own == null) {
				continue;
			}
			ExpiryReader.Dates dates = files.find(own.getFirst().id())
				.map(stored -> reader.read(stored.path(), record.usualMonths()))
				.orElse(ExpiryReader.Dates.NONE);
			transaction.executeWithoutResult(status -> records.findById(record.getId())
				.filter(current -> !current.areDatesRead())
				.ifPresent(current -> current.read(dates, false)));
		}
	}

}
