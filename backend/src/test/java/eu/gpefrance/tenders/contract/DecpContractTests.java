package eu.gpefrance.tenders.contract;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.filter.DomainRules;
import tools.jackson.databind.json.JsonMapper;

/** Reading of a contract of the DECP export, as received on 22/12/2026. */
class DecpContractTests {

	@Test
	void readsAgainWhenTheLastMorningWasMissed() {
		Instant now = Instant.parse("2026-12-28T14:51:00Z");
		assertThat(DecpCollector.due(null, now)).isTrue();
		assertThat(DecpCollector.due(Instant.parse("2026-12-22T14:00:00Z"), now)).isTrue();
		assertThat(DecpCollector.due(Instant.parse("2026-12-28T05:01:00Z"), now)).isFalse();
		// Before 6:00 in Paris, the reading of the day before is enough.
		assertThat(DecpCollector.due(Instant.parse("2026-12-27T05:01:00Z"), Instant.parse("2026-12-28T04:00:00Z"))).isFalse();
	}

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private static final String ROW = """
			{"id": "2026T27869", "acheteur_id": "26630746100019", "titulaire_id_1": "41148365400025",
			 "objet": "Travaux d'éclairage public", "codecpv": "45316110-9", "montant": 9390.05,
			 "datenotification": "2026-12-14", "lieuexecution_code": "63100",
			 "lieuexecution_typecode": "Code postal", "procedure": "Procédure adaptée", "offresrecues": "2"}
			""";

	@Test
	void readsAContract() {
		DecpContract contract = DecpContract.from(JSON.readTree(ROW));

		assertThat(contract.decpId()).isEqualTo("2026T27869");
		assertThat(contract.buyerSiret()).isEqualTo("26630746100019");
		assertThat(contract.winnerId()).isEqualTo("41148365400025");
		assertThat(contract.cpvCode()).isEqualTo("45316110");
		assertThat(contract.amount()).isEqualByComparingTo(new BigDecimal("9390.05"));
		assertThat(contract.notifiedOn()).isEqualTo(LocalDate.of(2026, 12, 14));
		assertThat(contract.department()).isEqualTo("63");
		assertThat(contract.offersReceived()).isEqualTo(2);
		assertThat(DomainRules.of(contract.object(), List.of(contract.cpvCode()))).containsExactly(DomainRules.ELECTRICITY);
	}

	@Test
	void readsCdlAsNotGivenAndRefusesARowWithoutObject() {
		var row = (tools.jackson.databind.node.ObjectNode) JSON.readTree(ROW);
		row.put("titulaire_id_1", "CDL");
		row.put("offresrecues", "CDL");
		DecpContract contract = DecpContract.from(row);
		assertThat(contract.winnerId()).isNull();
		assertThat(contract.offersReceived()).isNull();

		row.remove("objet");
		assertThat(DecpContract.from(row)).isNull();
	}

	@Test
	void findsTheDepartment() {
		assertThat(DecpContract.department("75", "Code département")).isEqualTo("75");
		assertThat(DecpContract.department("97411", "Code postal")).isEqualTo("974");
		assertThat(DecpContract.department("2A004", "Code commune")).isEqualTo("2A");
		assertThat(DecpContract.department("84", "Code région")).isNull();
	}

	@Test
	void keepsTheContractsOfTheDepartmentsChosen() {
		DecpContract contract = DecpContract.from(JSON.readTree(ROW));
		assertThat(DecpCollector.inDepartments(contract, List.of())).isTrue();
		assertThat(DecpCollector.inDepartments(contract, List.of("63"))).isTrue();
		assertThat(DecpCollector.inDepartments(contract, List.of("75"))).isFalse();
	}

}
