package eu.gpefrance.tenders.company;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The wordings of the real attestations of GPE, and those of the others. */
class ExpiryReaderTests {

	private static final LocalDate TODAY = LocalDate.of(2026, 12, 29);

	@ParameterizedTest
	@CsvSource(delimiter = '|', nullValues = "-", value = {
			"Edité le 30 septembre 2025. Valable du 24/09/2025 au 23/09/2026 | 0 | 2025-09-24 | 2026-09-23",
			"Période couverte par le certificat : 19 juillet 2026 au 19 juillet 2027 Fait le 30 mai 2026 | 0 | 2026-07-19 | 2027-07-19",
			"ATec valide jusqu'au 08/07/2027. Période de validité : du 01/01/2026 au 31/12/2026 | 0 | 2026-01-01 | 2026-12-31",
			"Fait à Vitrolles, le 1er mars 2026. Attestation valable jusqu’au 31/08/2026 | 0 | 2026-03-01 | 2026-08-31",
			"Date d'expiration : 02.05.2028 | 0 | - | 2028-05-02",
			"Délivrée le 10/01/2026, cette attestation est valable six mois | 0 | 2026-01-10 | 2026-07-10",
			"MARSEILLE, le 06/03/2026 La validité de ce document s'effectue sur urssaf.fr | 6 | 2026-03-06 | 2026-09-06",
			"Extrait Kbis à jour au 2 avril 2026 Date d'immatriculation 28/02/2025 | 3 | 2026-04-02 | 2026-07-02",
			"Date de délivrance Date of issue : 14/01/2026 | 0 | 2026-01-14 | -",
			"Exercice du 01/01/2025 au 31/12/2025 : 3 200 000 € | 0 | - | -",
			"Nom, prénoms né le 21/10/1995 à Aix | 3 | - | -", "Valable du 45/13/2026 au 99/99/2026 | 0 | - | -" })
	void readsTheDates(String text, int usualMonths, LocalDate issued, LocalDate expires) {
		ExpiryReader.Dates dates = ExpiryReader.find(text, usualMonths, TODAY);

		assertThat(dates.issuedOn()).isEqualTo(issued);
		assertThat(dates.expiresOn()).isEqualTo(expires);
	}

	@Test
	void saysWhereTheDatesComeFrom() {
		assertThat(ExpiryReader.find("Valable  du\n24/09/2025 au 23/09/2026", 0, TODAY).source())
			.isEqualTo("« Valable du 24/09/2025 au 23/09/2026 »");
		assertThat(ExpiryReader.find("MARSEILLE, le 06/03/2026", 6, TODAY).source()).startsWith("Durée habituelle : 6 mois");
	}

	@Test
	void aTypedEndIsKeptUnlessTheFileIsReplaced() {
		CompanyDocument document = new CompanyDocument();
		document.apply(new CompanyDocument.Request(CompanyDocument.Category.INSURANCE, "Décennale", null,
				LocalDate.of(2026, 6, 30), null));
		ExpiryReader.Dates read = new ExpiryReader.Dates(LocalDate.of(2027, 1, 1), LocalDate.of(2027, 12, 31), "« lu »");

		document.read(read, false);
		assertThat(document.endsOn()).isEqualTo("2026-06-30");

		document.read(read, true);
		assertThat(document.endsOn()).isEqualTo("2027-12-31");
		assertThat(document.startsOn()).isEqualTo("2027-01-01");
	}

}
