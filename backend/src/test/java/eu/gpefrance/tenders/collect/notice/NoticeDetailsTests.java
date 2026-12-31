package eu.gpefrance.tenders.collect.notice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Contact;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Criterion;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Fact;
import tools.jackson.databind.json.JsonMapper;

/** What the notice says is shown whatever its schema, for the tenders already collected too. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class NoticeDetailsTests {

	/** Two lots judged differently, in the XML of TED: the BOAMP gives the same in JSON. */
	private static final String EFORMS = """
			<ContractNotice xmlns="n" xmlns:cac="a" xmlns:cbc="b" xmlns:efac="c" xmlns:efbc="d">
			  <efac:Organization><efac:Company><cac:PartyIdentification><cbc:ID>ORG-1</cbc:ID></cac:PartyIdentification>
			    <cac:PartyName><cbc:Name>Ville Exemple</cbc:Name></cac:PartyName>
			    <cac:PostalAddress><cbc:StreetName>1 rue Test</cbc:StreetName><cbc:CityName>Exemple</cbc:CityName><cbc:PostalZone>13000</cbc:PostalZone></cac:PostalAddress>
			    <cac:Contact><cbc:Name>Achats</cbc:Name><cbc:Telephone>0400000000</cbc:Telephone></cac:Contact></efac:Company></efac:Organization>
			  <efac:Organization><efac:Company><cac:PartyIdentification><cbc:ID>ORG-2</cbc:ID></cac:PartyIdentification>
			    <cac:PartyName><cbc:Name>Tribunal</cbc:Name></cac:PartyName><cac:Contact><cbc:Telephone>0499999999</cbc:Telephone></cac:Contact></efac:Company></efac:Organization>
			  <cac:ContractingParty><cac:Party><cac:PartyIdentification><cbc:ID>ORG-1</cbc:ID></cac:PartyIdentification></cac:Party></cac:ContractingParty>
			  <cac:ProcurementProject><cbc:Description>Travaux</cbc:Description>
			    <cbc:Note>La visite est obligatoire pour le lot 1. Pour les autres lots, la visite n'est pas obligatoire.</cbc:Note></cac:ProcurementProject>
			  %s%s
			</ContractNotice>""".formatted(lot(1, 55), lot(2, 70));

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	private static String lot(int number, int price) {
		return """
				<cac:ProcurementProjectLot><cbc:ID>LOT-000%d</cbc:ID>
				  <cac:TenderingTerms><cbc:VariantConstraintCode>not-allowed</cbc:VariantConstraintCode>
				    <cac:AwardingTerms><cac:AwardingCriterion><cac:SubordinateAwardingCriterion>
				      <efac:AwardCriterionParameter><efbc:ParameterCode>per-exa</efbc:ParameterCode><efbc:ParameterNumeric>%d.0</efbc:ParameterNumeric></efac:AwardCriterionParameter>
				      <cbc:AwardingCriterionTypeCode>price</cbc:AwardingCriterionTypeCode><cbc:Description>Prix  Le critère prix sera calculé en TTC</cbc:Description>
				    </cac:SubordinateAwardingCriterion></cac:AwardingCriterion></cac:AwardingTerms></cac:TenderingTerms>
				  <cac:ProcurementProject><cbc:Name>Lot %d</cbc:Name><cbc:Description>Contenu du lot %d</cbc:Description>
				    <cac:PlannedPeriod><cbc:DurationMeasure unitCode="MONTH">%d</cbc:DurationMeasure></cac:PlannedPeriod></cac:ProcurementProject>
				</cac:ProcurementProjectLot>""".formatted(number, price, number, number, 6 * number);
	}

	@BeforeEach
	void clear() {
		jdbc.execute("TRUNCATE tender, raw_notice RESTART IDENTITY CASCADE");
	}

	@Test
	void readsAnEformsNoticeLotByLot() throws Exception {
		NoticeDetails details = NoticeDetailsReader.eforms(NoticeXml.read(EFORMS));

		// The court is not someone to ask.
		assertThat(details.contacts()).containsExactly(
				new Contact("Acheteur", "Ville Exemple", "Achats", "1 rue Test, 13000 Exemple", "0400000000", null, null));
		assertThat(details.visit().required()).isTrue();
		assertThat(details.criteria()).extracting(criteria -> criteria.lots(), criteria -> criteria.items())
			.containsExactly(tuple(List.of("1"), List.of(new Criterion("Prix", "Le critère prix sera calculé en TTC", "55 %"))),
					tuple(List.of("2"), List.of(new Criterion("Prix", "Le critère prix sera calculé en TTC", "70 %"))));
		// Said once when it is the same for every lot.
		assertThat(details.facts()).contains(new Fact("Durée", List.of("1"), "6 mois"),
				new Fact("Durée", List.of("2"), "12 mois"), new Fact("Variantes", List.of(), "Non autorisées"));
		assertThat(details.lotContents()).containsEntry("1", "Contenu du lot 1");
	}

	@Test
	void leavesOutWhatOnlySendsToTheDocuments() {
		NoticeDetails details = NoticeDetailsReader.read(JsonMapper.shared().readTree("""
				{"FNSimple": {"organisme": {"nomOfficiel": "Ville Exemple", "cp": "13000", "ville": "Exemple"},
				 "initial": {"communication": {"telContact": "0400000000"},
				  "procedure": {"capaciteTech": "Voir règlement de la consultation", "capaciteEcoFin": "Assurance décennale, voir règlement",
				   "criteresAttrib": "Critères énoncés dans les documents de la consultation"},
				  "natureMarche": {"dureeMois": "6"},
				  "informComplementaire": {"oui": {"visiteDetail": "Visite facultative le 14/01/2027"}}}}}"""));

		assertThat(details.criteria()).isEmpty();
		assertThat(details.facts()).containsExactly(new Fact("Durée", List.of(), "6 mois"),
				new Fact("Capacité financière", List.of(), "Assurance décennale, voir règlement"));
		assertThat(details.visit()).isEqualTo(new NoticeDetails.Visit(false, "Visite facultative le 14/01/2027"));
	}

	@Test
	void givesTheNoticeOfATenderAlreadyCollected() throws Exception {
		long tender = tender("BOAMP", new ClassPathResource("boamp/mapa.json").getContentAsString(StandardCharsets.UTF_8));
		assertThat(mvc.get().uri("/api/tenders/{id}/notice", tender).with(TestUsers.user())).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					{"contacts": [{"role": "Acheteur", "name": "Ville Liévin", "person": "Dany PAIVA",
					  "address": "45 rue Edouard Vaillant, 62800 Liévin", "phone": "0321448818"}]}""");

		long project = tender("APPROCH",
				"{\"project\": {\"duree_previsionnelle_du_marche\": 48, \"montant_estime_du_marche\": \"5M - 10M€\"}}");
		assertThat(mvc.get().uri("/api/tenders/{id}/notice", project).with(TestUsers.user())).bodyJson()
			.isLenientlyEqualTo("{\"facts\": [{\"label\": \"Durée\", \"text\": \"48 mois\"}, {\"text\": \"5M - 10M€\"}]}");

		assertThat(mvc.get().uri("/api/tenders/999/notice").with(TestUsers.user())).hasStatusOk();
		assertThat(mvc.get().uri("/api/tenders/{id}/notice", tender)).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	private long tender(String source, String payload) {
		long raw = jdbc.queryForObject(
				"INSERT INTO raw_notice (source, external_id, payload) VALUES (?, '26-1', ?::jsonb) RETURNING id", Long.class,
				source, payload);
		long id = jdbc.queryForObject("""
				INSERT INTO tender (source, external_id, title, status, created_at, updated_at)
				VALUES (?, '26-1', 'Marché', 'ACTIVE', now(), now()) RETURNING id""", Long.class, source);
		jdbc.update("""
				INSERT INTO tender_notice (tender_id, raw_notice_id, external_id, kind, source)
				VALUES (?, ?, '26-1', 'INITIAL', ?)""", id, raw, source);
		return id;
	}

}
