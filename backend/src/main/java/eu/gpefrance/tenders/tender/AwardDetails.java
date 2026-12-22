package eu.gpefrance.tenders.tender;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Who won a contract or one of its lots, as an award notice publishes it.
 * @param lotNumber the lot, null for the whole contract
 * @param winnerId SIRET or other identifier of the winner, null when not given
 * @param amount null when not given
 * @param awardedAt null when not given: the publication date is used
 */
public record AwardDetails(String lotNumber, String winner, String winnerId, BigDecimal amount, LocalDate awardedAt) {
}
