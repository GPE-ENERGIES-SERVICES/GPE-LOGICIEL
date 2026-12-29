package eu.gpefrance.tenders.company;

import java.time.LocalDate;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;

/**
 * A line of the company whose file says from when to when it is valid
 * (document, certification, habilitation): its dates are read in it, and a
 * user can always type others.
 * @param <Q> the request that sets its values
 */
@MappedSuperclass
public abstract class DatedRecord<Q> extends CompanyRecord<Q> {

	@Column(name = "expires_on")
	private LocalDate expiresOn;

	/** The words the dates were read from, or null when a user typed them. */
	@Column(name = "dates_source")
	private String datesSource;

	@Column(name = "dates_read", nullable = false)
	private boolean datesRead;

	abstract LocalDate startsOn();

	abstract void startOn(LocalDate day);

	/** How long it is accepted when its file does not say it, in months; 0 when there is no usage. */
	int usualMonths() {
		return 0;
	}

	@Override
	LocalDate endsOn() {
		return expiresOn;
	}

	/** The dates of the form: changed by the user, they no longer come from the file. */
	void typed(LocalDate start, LocalDate end) {
		if (!java.util.Objects.equals(start, startsOn()) || !java.util.Objects.equals(end, expiresOn)) {
			datesSource = null;
		}
		startOn(start);
		expiresOn = end;
	}

	boolean areDatesRead() {
		return datesRead;
	}

	/**
	 * Takes the dates read in its file.
	 * @param replaced the file replaces a former one: its dates replace the
	 * former ones; otherwise an end typed by a user is kept
	 */
	void read(ExpiryReader.Dates dates, boolean replaced) {
		datesRead = true;
		if (dates.source() == null || (!replaced && expiresOn != null)) {
			return;
		}
		if (dates.issuedOn() != null) {
			startOn(dates.issuedOn());
		}
		if (dates.expiresOn() != null) {
			expiresOn = dates.expiresOn();
		}
		if (startsOn() != null && expiresOn != null && startsOn().isAfter(expiresOn)) {
			// The date left from the former file no longer holds.
			if (dates.expiresOn() == null) {
				expiresOn = null;
			}
			else {
				startOn(null);
			}
		}
		datesSource = dates.source();
	}

}
