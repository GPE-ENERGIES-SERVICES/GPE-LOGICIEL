package eu.gpefrance.tenders.collect;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import eu.gpefrance.tenders.ClockConfiguration;

/** Wordings of real rectifications of the BOAMP. */
class DeadlineInWordsTests {

	private static final LocalDate PUBLISHED = LocalDate.of(2026, 11, 3);

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
			2027-01-12T12:00 | Rubrique : Date et heure limites de réception des plis, Au lieu de 15/12/2026 à 12h00, lire 12/01/2027 à 12h00
			2026-11-20T09:00 | Rubrique : Date et heure limites de réception des plis, Au lieu de 01/12/2026 à 12h00, lire 20/11/2026 à 09h00
			2026-12-01T12:00 | Remise des offres: Au lieu du 13/11/2026 à 12h00 au plus tard. Lire 01/12/2026 à 12h00 au plus tard. Date d'ouverture des offres: Au lieu de Date non définie. Lire 02/12/2026 à 09h00 au plus tard.
			2026-12-17T16:00 | A la section 3 Procédure, pour la date et heure limite de réception des plis, au lieu de lire 14/12/2026 à 12h00 il conviendra de lire 17/12/2026 à 16h00
			2026-12-01T10:00 | La date limite de remise des offres est reportée du 24 novembre 2026 à 10 heures au 1er décembre 2026 à 10 heures.
			2026-12-09T12:00 | La date limite de remise des offres est repoussée au 9 décembre 2026 à 12h00 et la date limite pour poser des questions est repoussée au 30 décembre 2026.
			2026-12-04T12:00 | La date limite de remise des offres est reportée au 4 DECEMBRE 2026 A 12H00, en lieu et place du 20 novembre 2026 à 12h00.
			2026-11-18T17:00 | Ainsi, les offres devront êtres remises au plus tard le mercredi 18 novembre 2026 à 17h00.
			2026-11-23T23:59 | Date limite de remise des offres 23/11/2026. Modification du CCP: article 1.4
			""")
	void readsTheNewDeadline(LocalDateTime expected, String text) {
		assertThat(DeadlineInWords.read(text, PUBLISHED))
			.contains(expected.atZone(ClockConfiguration.ZONE).toInstant());
	}

	@Test
	void keepsQuietWithoutANewDeadline() {
		assertThat(DeadlineInWords.read(null, PUBLISHED)).isEmpty();
		assertThat(DeadlineInWords.read("Modification de la date limite de remise des offres.", PUBLISHED)).isEmpty();
		assertThat(DeadlineInWords.read("Une visite est obligatoire le 12/11/2026 à 9h00.", PUBLISHED)).isEmpty();
		assertThat(DeadlineInWords.read("La date limite de remise des offres est décalée au 26 février 2026 12H00", PUBLISHED))
			.isEmpty();
	}

}
