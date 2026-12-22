package eu.gpefrance.tenders.collect.boamp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.math.BigDecimal;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.tender.AwardDetails;

class BoampAwardTextTests {

	@Test
	void readsTheWinnerOfTheBoampForm() {
		assertThat(BoampNoticeParser.freeTextAwards("Nombre d'offres reçues : 11\nDate d'attribution : 22/12/26\n"
				+ "Marché n° : Th26-120\nIris Conseil Regions, 48 Pl Mazelle, 57000 Metz\nMontant Ht  : 200 000,00 Euros"))
			.extracting(AwardDetails::lotNumber, AwardDetails::winner, AwardDetails::amount, AwardDetails::awardedAt)
			.containsExactly(tuple(null, "Iris Conseil Regions", new BigDecimal("200000.00"), LocalDate.of(2026, 12, 22)));
	}

	@Test
	void readsOneWinnerPerLotAndSkipsTheLotsWithout() {
		assertThat(BoampNoticeParser.freeTextAwards("Lot N° 1 - Dommages\nCe lot a été déclaré Infructueux.\n"
				+ "Lot N° 3 - Flotte\nDate d'attribution : 27/11/26\nMaif, 200 Av Salvador Allende, 79000 Niort\n"
				+ "Montant indéfini"))
			.extracting(AwardDetails::lotNumber, AwardDetails::winner, AwardDetails::amount)
			.containsExactly(tuple("3", "Maif", null));
	}

	@Test
	void readsAWinnerWrittenInASentence() {
		assertThat(BoampNoticeParser.freeTextAwards("Le marché a été attribué à SAS G2T pour un montant de 130 989,96 € HT."))
			.extracting(AwardDetails::winner, AwardDetails::amount)
			.containsExactly(tuple("SAS G2T", new BigDecimal("130989.96")));
		assertThat(BoampNoticeParser.freeTextAwards("Attribution du marché à la société SELFEE le 01/12/2026.\nSiret 82815458300011"))
			.extracting(AwardDetails::winner, AwardDetails::winnerId)
			.containsExactly(tuple("SELFEE", "82815458300011"));
		assertThat(BoampNoticeParser.freeTextAwards("TOTALENERGIES MARKETING FRANCE"))
			.extracting(AwardDetails::winner)
			.containsExactly("TOTALENERGIES MARKETING FRANCE");
	}

	@Test
	void readsNoWinnerWhenThereIsNone() {
		assertThat(BoampNoticeParser.freeTextAwards("Cet avis a été déclaré Sans Suite")).isEmpty();
		assertThat(BoampNoticeParser.freeTextAwards("Voir données essentielles - profil acheteur")).isEmpty();
	}

}
