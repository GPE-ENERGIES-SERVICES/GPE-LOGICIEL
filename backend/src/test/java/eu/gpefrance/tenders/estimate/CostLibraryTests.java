package eu.gpefrance.tenders.estimate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.util.List;

import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import eu.gpefrance.tenders.TestUsers;
import eu.gpefrance.tenders.TestcontainersConfiguration;

/**
 * The quotes of GPE in the price library: what each work costs it, used to
 * price an estimate without the AI, at three levels of prices, and hidden from
 * who may not see it. Every figure here is invented.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CostLibraryTests {

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private JdbcTemplate jdbc;

	@BeforeEach
	void prepare() throws Exception {
		jdbc.execute("TRUNCATE price_library_import, estimate, tender, pricing_rate RESTART IDENTITY CASCADE");
		jdbc.update("UPDATE pricing_coefficient SET coefficient = 1.25");
		jdbc.update("UPDATE pricing_settings SET price_index_rate = 0, min_margin_rate = 0.15");
		jdbc.update("""
				INSERT INTO pricing_rate (code, label, type, unit, cost, active, updated_at)
				VALUES ('POSE', 'Poseur', 'LABOR', 'h', 40, true, now()), ('ETUDE', 'Études', 'LABOR', 'h', 60, true, now())""");
		jdbc.update("""
				INSERT INTO tender (source, external_id, title, status, created_at, updated_at)
				VALUES ('BOAMP', '26-1', 'École', 'ACTIVE', now(), now())""");
		// 45 kWc and 90 kWc: a structure of 100 € a kWc in both, the same studies whatever the size.
		assertThat(upload("900001", 100)).hasStatus(HttpStatus.CREATED);
		assertThat(upload("900002", 200)).hasStatus(HttpStatus.CREATED);
	}

	@Test
	void readsAQuoteWithItsCostsAndNeverItsClient() throws Exception {
		assertThat(mvc.get().uri("/api/price-library/imports").with(TestUsers.user())).bodyJson()
			.extractingPath("$[0]")
			.asMap()
			.containsEntry("label", "Devis 900002")
			.containsEntry("quoteNumber", "900002")
			.containsEntry("priceYear", 2026)
			.containsEntry("domain", "PHOTOVOLTAIC")
			.containsEntry("itemCount", 4);
		assertThat(jdbc.queryForObject("SELECT power_kwc FROM price_library_import WHERE quote_number = '900002'",
				BigDecimal.class)).isEqualByComparingTo("90");
		assertThat(jdbc.queryForList("SELECT chapter FROM price_library_item WHERE chapter IS NOT NULL", String.class))
			.isNotEmpty()
			.noneMatch(chapter -> chapter.contains("CLIENT SECRET"));
		// The same quote again would count twice in the usual costs.
		assertThat(upload("900001", 100)).hasStatus(HttpStatus.BAD_REQUEST);
	}

	@Test
	void namesAQuoteLikeThePriceScheduleOfTheSameJob() throws Exception {
		jdbc.update("""
				INSERT INTO price_library_import (label, file_name, item_count, imported_at) VALUES ('505 Mairie', 'a.xls', 5, now())""");
		for (int i = 1; i <= 5; i++) {
			jdbc.update("""
					INSERT INTO price_library_item (import_id, sheet, source_row, designation, unit_price)
					VALUES ((SELECT max(id) FROM price_library_import), 'DPGF', ?, 'Ligne', ?)""", i, new BigDecimal(i * 100 + ".37"));
		}
		byte[] file = quote("900003", List.of(new Object[] { "Signalisation", "Ens", 1, 10, 0, 100.37 },
				new Object[] { "Onduleur 20 kVA", "U", 1, 10, 0, 200.37 }, new Object[] { "Armoire", "U", 1, 10, 0, 300.37 },
				new Object[] { "Consuel", "Ens", 1, 10, 0, 400.37 }, new Object[] { "DOE", "Ens", 1, 10, 0, 500.37 }));

		assertThat(upload(file)).bodyJson().extractingPath("$.label").isEqualTo("Devis 900003 · 505 Mairie");
	}

	@Test
	void pricesAnEstimateFromTheQuotesWithoutTheAi() throws Exception {
		estimate();
		assertThat(post("/api/estimates/1/library-price-suggestions", "", TestUsers.user())).hasStatusOk();

		// 200 modules of 450 Wc: 90 kWc. The structure at 100 € a kWc, shared between its two lines.
		assertThat(jdbc.queryForMap("SELECT kind, price, quantity, rate_code FROM estimate_suggestion WHERE item_id = 2"))
			.containsEntry("kind", "COST")
			.containsEntry("rate_code", "POSE")
			.satisfies(found -> assertThat((BigDecimal) found.get("price")).isEqualByComparingTo("4500"));
		// The studies do not follow the size; their hour costs what the studies cost.
		assertThat(jdbc.queryForMap("SELECT price, quantity, rate_code FROM estimate_suggestion WHERE item_id = 4"))
			.containsEntry("rate_code", "ETUDE")
			.satisfies(found -> assertThat((BigDecimal) found.get("quantity")).isEqualByComparingTo("30"));
		// Nothing known: left to price, never invented.
		assertThat(jdbc.queryForObject("SELECT count(*) FROM estimate_suggestion WHERE item_id = 5", Long.class)).isZero();

		assertThat(post("/api/estimate-suggestions/1/acceptance", "", TestUsers.user())).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					{"items": [{"id": 1, "priceMode": "COMPOSED", "unitCost": 76.0, "unitPrice": 95.0, "toCheck": true,
					  "components": [{"type": "SUPPLY", "unitCost": 60.0}, {"type": "LABOR", "quantity": 0.4, "rateCode": "POSE"}]},
					  {}, {}, {}, {}]}""");
	}

	/** The « PM » and the titles of a schedule ask for no price, and do not hide that it is about a solar plant. */
	@Test
	void leavesTheTitlesAndTheRemindersOfASchedule() throws Exception {
		assertThat(post("/api/tenders/1/estimates", "{}", TestUsers.user())).hasStatus(HttpStatus.CREATED);
		item("Modules photovoltaïques", "U", 200);
		item("Structure porteuse", "Ens.", 1);
		item("Consuel", "PM", 1);
		for (int i = 0; i < 3; i++) {
			item("Textes et normes", "PM", 1);
		}
		item("Onduleurs", "titre", 1);
		jdbc.update("UPDATE estimate_item SET quantity = NULL, unit = nullif(unit, 'titre') WHERE unit IN ('PM', 'titre')");
		assertThat(post("/api/estimates/1/library-price-suggestions", "", TestUsers.user())).hasStatusOk();

		assertThat(jdbc.queryForList("SELECT DISTINCT item_id FROM estimate_suggestion ORDER BY 1", Long.class))
			.containsExactly(1L, 2L);
	}

	/** A schedule supplying on some lines, laying on one, its cabling under a single price. */
	@Test
	void pricesTheGatheredCablingAndTheLayingOfThePlant() throws Exception {
		assertThat(post("/api/tenders/1/estimates", "{}", TestUsers.user())).hasStatus(HttpStatus.CREATED);
		item("Fourniture des modules photovoltaïques", "u", 200);
		item("Câblage, chemins de câbles et mises à la terre", "ens", 1);
		item("Pose de la centrale photovoltaïque", "ens", 1);
		item("Fourniture et pose d'un dispositif de sécurisation d'accès aux onduleurs", "ens", 1);
		jdbc.update("""
				INSERT INTO estimate_suggestion (estimate_id, item_id, kind, status, text, quantity, rate_code, created_at)
				VALUES (1, 3, 'LABOR', 'PENDING', 'Ancienne proposition', 400, 'POSE', now()),
				       (1, 3, 'CHECK', 'PENDING', 'Point à vérifier', NULL, NULL, now())""");
		assertThat(post("/api/estimates/1/library-price-suggestions", "", TestUsers.user())).hasStatusOk();

		assertThat(jdbc.queryForMap("SELECT price, quantity FROM estimate_suggestion WHERE item_id = 2 AND kind = 'COST'"))
			.satisfies(found -> assertThat((BigDecimal) found.get("price")).isEqualByComparingTo("750"))
			.satisfies(found -> assertThat((BigDecimal) found.get("quantity")).isEqualByComparingTo("22.5"));
		// The hours of the modules and of the structure: those of the cables are on their own line.
		assertThat(jdbc.queryForMap("SELECT id, price, quantity FROM estimate_suggestion WHERE item_id = 3 AND kind = 'COST'"))
			.satisfies(found -> assertThat((BigDecimal) found.get("price")).isZero())
			.satisfies(found -> assertThat((BigDecimal) found.get("quantity")).isEqualByComparingTo("120"));
		// A door is neither an inverter nor work at height.
		assertThat(jdbc.queryForObject("SELECT count(*) FROM estimate_suggestion WHERE item_id = 4", Long.class)).isZero();

		// Taking the cost drops the hours the AI had proposed, not what it asked to check.
		Long laying = jdbc.queryForObject("SELECT id FROM estimate_suggestion WHERE item_id = 3 AND kind = 'COST'", Long.class);
		assertThat(post("/api/estimate-suggestions/" + laying + "/acceptance", "", TestUsers.user())).hasStatusOk();
		assertThat(jdbc.queryForList("SELECT kind || ' ' || status FROM estimate_suggestion WHERE item_id = 3 ORDER BY 1",
				String.class))
			.containsExactly("CHECK PENDING", "COST ACCEPTED");
	}

	/** A quote for the labour alone gives the hours, and never a price without the supplies. */
	@Test
	void knowsTheTimesOfElectricalWorksWithoutTheirSupplies() throws Exception {
		assertThat(upload(quote("900010", List.of(new Object[] { "Pose PC étanche 2x16A", "u", 10, 0, 0.6, 25 },
				new Object[] { "m de R2V 3G2,5mm² CU", "ml", 100, 0, 0.05, 2 },
				new Object[] { "TD Atelier", "u", 1, 0, 10, 400 })))).hasStatus(HttpStatus.CREATED);
		assertThat(post("/api/tenders/1/estimates", "{}", TestUsers.user())).hasStatus(HttpStatus.CREATED);
		item("Prise de courant 2P+T 16A", "u", 5);
		item("Pose de prises de courant 16A", "u", 5);
		item("Câble U1000 R2V 3G4 mm²", "ml", 50);
		item("Câble U1000 R2V 5G35 mm²", "ml", 50);
		item("Poste de travail 4PC + 2RJ45", "u", 5);
		item("Dépose des prises de courant", "u", 5);
		item("Prises de courant", "ens", 1);
		assertThat(post("/api/estimates/1/library-price-suggestions", "", TestUsers.user())).hasStatusOk();

		assertThat(jdbc.queryForList("""
				SELECT item_id || ' ' || coalesce(price::text, 'à chiffrer') || ' ' || quantity::float
				FROM estimate_suggestion ORDER BY item_id""", String.class))
			.containsExactly("1 à chiffrer 0.6", "2 0.00 0.6", "3 à chiffrer 0.05");

		// Accepted, the item waits for its supplies: no amount that would pass for its price.
		assertThat(post("/api/estimate-suggestions/1/acceptance", "", TestUsers.user())).hasStatusOk().bodyJson()
			.isLenientlyEqualTo("""
					{"items": [{"id": 1, "unitPrice": null, "components": [{"type": "SUPPLY", "label": "Matériel à chiffrer", "unitCost": null},
					  {"type": "LABOR", "quantity": 0.6}]}, {}, {}, {}, {}, {}, {}]}""");
		assertThat(mvc.get().uri("/api/price-library/cost-references").with(TestUsers.user())).bodyText()
			.contains("Câbles d'énergie 2,5 mm²");
	}

	@Test
	void takesTheCostOfTheSameWordsAndCountsPiecesApart() throws Exception {
		assertThat(upload(quote("900011", List.of(new Object[] { "Noyau informatique", "u", 10, 0, 0.3, 12 },
				new Object[] { "m de R2V 3G2,5mm² CU", "ml", 100, 0, 0.05, 2 })))).hasStatus(HttpStatus.CREATED);
		assertThat(post("/api/tenders/1/estimates", "{}", TestUsers.user())).hasStatus(HttpStatus.CREATED);
		item("Fourniture des modules photovoltaïques", "u", 200);
		item("NOYAU INFORMATIQUE", "U", 5);
		item("Tirage 3G2,5 FR-N1", "U", 500);
		item("Plots de structure", "u", 120);
		assertThat(post("/api/estimates/1/library-price-suggestions", "", TestUsers.user())).hasStatusOk();

		assertThat(jdbc.queryForObject("SELECT quantity FROM estimate_suggestion WHERE item_id = 2", BigDecimal.class))
			.isEqualByComparingTo("0.3");
		assertThat(jdbc.queryForObject("SELECT quantity FROM estimate_suggestion WHERE item_id = 3", BigDecimal.class))
			.isEqualByComparingTo("0.05");
		// 120 pieces: never the structure of the whole job, 9 000 €, shared between them.
		assertThat(jdbc.queryForList("SELECT 1 FROM estimate_suggestion WHERE item_id = 4 AND kind = 'COST'")).isEmpty();
	}

	@Test
	void putsAnEstimateAtALevelOfPricesAboveTheMinimumMargin() throws Exception {
		estimate();
		post("/api/estimates/1/library-price-suggestions", "", TestUsers.user());
		post("/api/estimate-suggestions/1/acceptance", "", TestUsers.user());

		// Coefficient 1.25: a margin of 20 %, 11.1 % ten per cent lower.
		assertThat(mvc.get().uri("/api/estimates/1/price-levels").with(TestUsers.user())).bodyJson().isLenientlyEqualTo("""
				[{"level": "AGGRESSIVE", "totalHt": 17100.0, "belowMinimum": true, "current": false},
				 {"level": "NORMAL", "totalHt": 19000.0, "marginRate": 0.2, "belowMinimum": false, "current": true},
				 {"level": "CAUTIOUS", "totalHt": 20520.0, "belowMinimum": false, "current": false}]""");
		assertThat(post("/api/estimates/1/price-level", "{\"level\": \"AGGRESSIVE\"}", TestUsers.user()))
			.hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(post("/api/estimates/1/price-level", "{\"level\": \"CAUTIOUS\"}", TestUsers.user())).bodyJson()
			.extractingPath("$.totalHt")
			.isEqualTo(20520.0);
		// And back: the normal level is that of the settings, whatever was applied before.
		assertThat(post("/api/estimates/1/price-level", "{\"level\": \"NORMAL\"}", TestUsers.user())).bodyJson()
			.extractingPath("$.totalHt")
			.isEqualTo(19000.0);
	}

	@Test
	void letsAnyoneWithTheCostsSetTheLevelByHand() throws Exception {
		estimate();
		post("/api/estimates/1/library-price-suggestions", "", TestUsers.user());
		post("/api/estimate-suggestions/1/acceptance", "", TestUsers.user());

		// 15 % below: under the minimum margin, shown so and yet accepted, as it was chosen.
		assertThat(post("/api/estimates/1/price-level", "{\"level\": \"CUSTOM\", \"rate\": -0.15}", TestUsers.user()))
			.bodyJson()
			.extractingPath("$.totalHt")
			.isEqualTo(16150.0);
		assertThat(mvc.get().uri("/api/estimates/1/price-levels").with(TestUsers.user())).bodyJson().isLenientlyEqualTo("""
				[{"current": false}, {"level": "NORMAL", "totalHt": 19000.0, "current": false}, {"current": false},
				 {"level": "CUSTOM", "rate": -0.15, "totalHt": 16150.0, "belowMinimum": true, "current": true}]""");
		// The supplies alone moved, by the revision of the margin: no single rate says it.
		post("/api/estimates/1/margin-revision", "{\"target\": \"SUPPLIES\", \"margin\": 0.3, \"net\": false}", TestUsers.user());
		assertThat(mvc.get().uri("/api/estimates/1/price-levels").with(TestUsers.user())).bodyJson()
			.isLenientlyEqualTo("[{}, {}, {}, {\"level\": \"CUSTOM\", \"rate\": null, \"current\": true}]");
		// Back at a level, nothing is set by hand any more.
		post("/api/estimates/1/price-level", "{\"level\": \"NORMAL\"}", TestUsers.user());
		assertThat(mvc.get().uri("/api/estimates/1/price-levels").with(TestUsers.user())).bodyJson()
			.extractingPath("$.length()")
			.isEqualTo(3);
		for (String wrong : List.of("{\"level\": \"CUSTOM\"}", "{\"level\": \"CUSTOM\", \"rate\": -0.9}")) {
			assertThat(post("/api/estimates/1/price-level", wrong, TestUsers.user())).hasStatus(HttpStatus.BAD_REQUEST);
		}
	}

	@Test
	void hidesTheCostsFromWhoMayNotSeeThem() throws Exception {
		estimate();
		post("/api/estimates/1/library-price-suggestions", "", TestUsers.user());
		post("/api/estimate-suggestions/1/acceptance", "", TestUsers.user());
		RequestPostProcessor blind = TestUsers.userWithoutCosts();

		assertThat(mvc.get().uri("/api/estimates/1").with(blind)).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("""
					{"totalHt": 19000.0, "totalCost": null, "margin": null, "coefficients": {}, "breakdown": {"supplyCost": 0},
					 "items": [{"unitPrice": 95.0, "unitCost": null, "supplyUnitCost": null, "laborHours": null,
					            "supplyCoefficient": null, "components": []}, {}, {}, {}, {}]}""");
		assertThat(mvc.get().uri("/api/price-library?q=module").with(blind)).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("[{\"unitCost\": null, \"laborHours\": null, \"laborCost\": null}, {}]");
		for (String address : List.of("/api/estimates/1/price-levels", "/api/estimates/1/export", "/api/estimates/1/events",
				"/api/estimates/1/suggestions", "/api/pricing-settings", "/api/pricing-rates", "/api/supplier-offers?q=prise",
				"/api/suppliers", "/api/price-library/cost-references", "/api/guide-notes/PRICING",
				"/api/price-library/imports/1/file")) {
			assertThat(mvc.get().uri(address).with(blind)).as(address).hasStatus(HttpStatus.FORBIDDEN);
		}
		assertThat(mvc.get().uri("/api/price-library/cost-references").with(TestUsers.user())).hasStatusOk()
			.bodyJson()
			.isLenientlyEqualTo("{\"quotes\": 2, \"supplyCoefficient\": 1.3, \"laborCoefficient\": 1.2, \"hourlyCost\": 33.0}");
		assertThat(mvc.get().uri("/api/guide-notes/PRICING").with(TestUsers.user())).hasStatusOk();
	}

	@Test
	void knowsAWorkByWhatItsLineNamesFirst() {
		assertThat(WorkFamily.of("S5- 1 Fourniture & Pose des modules photovoltaïques")).isEqualTo(WorkFamily.MODULE);
		assertThat(WorkFamily.of("Mise à la terre des modules")).isEqualTo(WorkFamily.EARTHING);
		assertThat(WorkFamily.of("Câblage entre modules, y compris connecteurs")).isEqualTo(WorkFamily.CABLE_DC);
		assertThat(WorkFamily.of("Armoire électrique classe II, avec mise à la terre")).isEqualTo(WorkFamily.SWITCHBOARD);
		assertThat(WorkFamily.of("Onduleur triphasé 33 kVA - garantie 5 ans y compris supports")).isEqualTo(WorkFamily.INVERTER);
		assertThat(WorkFamily.of("Liaison AC onduleur / TGBT en câble R2V")).isEqualTo(WorkFamily.CABLE_AC);
		// The uninterruptible supply of a server is no solar inverter.
		assertThat(WorkFamily.of("Onduleur 230v")).isNull();
		assertThat(WorkFamily.of("· D.O.E.")).isEqualTo(WorkFamily.STUDIES);
		assertThat(WorkFamily.of("Tests avant réception")).isEqualTo(WorkFamily.TESTS);
		assertThat(WorkFamily.of("Fourniture, pose et raccordement de l'armoire AC")).isEqualTo(WorkFamily.SWITCHBOARD);
		assertThat(WorkFamily.isPart("Disjoncteur NSX400F 400A")).isTrue();
		assertThat(WorkFamily.isPart("Coffret AC avec disjoncteurs")).isFalse();
		assertThat(WorkFamily.of("Peinture des portes")).isNull();
		assertThat(WorkFamily.of("Dispositif de sécurisation d’accès aux onduleurs et coffrets AC")).isNull();
		assertThat(WorkFamily.of("Sécurisation de toiture et moyens d'accès")).isEqualTo(WorkFamily.ACCESS);
		assertThat(WorkFamily.wiring("Fourniture des matériels de câblage, chemins de câbles, raccordement, mises à la terre"))
			.containsExactlyInAnyOrder(WorkFamily.CABLE_TRAY, WorkFamily.CABLE_AC,
					WorkFamily.CABLE_DC, WorkFamily.EARTHING);
		assertThat(WorkFamily.wiring("Mise à la terre des chemins de câbles")).isEmpty();
		assertThat(WorkFamily.wiring("Armoire électrique, câblage et mise à la terre")).isEmpty();
		assertThat(WorkFamily.wiring("Câblage DC des modules")).isEmpty();
		assertThat(WorkFamily.isLaying("Pose de la centrale photovoltaïque")).isTrue();
		assertThat(WorkFamily.isLaying("Fourniture et pose des modules photovoltaïques")).isFalse();
		assertThat(WorkFamily.isLaying("Pose des modules photovoltaïques")).isFalse();
	}

	@Test
	void knowsAnElectricalWorkByItsWords() {
		assertThat(WorkTimes.Work.of("TD IRVE", "u")).isEqualTo(WorkTimes.Work.BOARD);
		assertThat(WorkTimes.Work.of("Prise RJ45 cat 6A", "u")).isEqualTo(WorkTimes.Work.DATA_SOCKET);
		assertThat(WorkTimes.Work.of("PC 4P 32A", "u")).isEqualTo(WorkTimes.Work.INDUSTRIAL_SOCKET);
		assertThat(WorkTimes.Work.of("Bloc autonome d'évacuation", "u")).isEqualTo(WorkTimes.Work.EMERGENCY_LIGHT);
		assertThat(WorkTimes.Work.of("Interrupteur différentiel 40A", "u")).isNull();
		assertThat(WorkTimes.Work.of("Détecteur optique de fumée", "u")).isEqualTo(WorkTimes.Work.FIRE_DETECTOR);
		assertThat(WorkTimes.Work.of("Prise de terre", "u")).isNull();
		assertThat(WorkTimes.Work.of("Alimentation des luminaires", "u")).isNull();
		assertThat(WorkTimes.Work.TRAY.size("Chemin de câbles dalle marine 300x50")).isEqualByComparingTo("300");
		assertThat(WorkTimes.Work.POWER_CABLE.size("AR2V 4x1x70 GL")).isEqualByComparingTo("70");
	}

	/** Modules, two lines of structure, the studies, and a work no quote knows. */
	private void estimate() {
		assertThat(post("/api/tenders/1/estimates", "{}", TestUsers.user())).hasStatus(HttpStatus.CREATED);
		item("Fourniture et pose des modules photovoltaïques 450 Wc", "u", 200);
		item("Structure porteuse", "ens", 1);
		item("Supports des modules", "ens", 1);
		item("Études d'exécution", "ens", 1);
		item("Nettoyage de la vitrerie", "ens", 1);
	}

	private void item(String designation, String unit, int quantity) {
		assertThat(post("/api/estimates/1/items", "{\"designation\": \"" + designation + "\", \"unit\": \"" + unit
				+ "\", \"quantity\": " + quantity + ", \"priceMode\": \"COMPOSED\"}", TestUsers.user()))
			.hasStatus(HttpStatus.CREATED);
	}

	private MvcTestResult post(String address, String body, RequestPostProcessor user) {
		return mvc.post().uri(address).contentType(MediaType.APPLICATION_JSON).content(body).with(csrf()).with(user).exchange();
	}

	private MvcTestResult upload(String number, int modules) throws Exception {
		return upload(quote(number, List.of(new Object[] { "Modules photovoltaïques 450 Wc", "U", modules, 60, 0.4, 90 },
				new Object[] { "Système d'intégration", "Ens", 1, 45 * modules, 0.2 * modules, 9000 },
				new Object[] { "Études d'exécution", "Ens", 1, 0, 30, 1800 },
				new Object[] { "Fourniture et pose câble solaire 6 mm²", "Ml", 500, 1, 0.03, 2.5 })));
	}

	private MvcTestResult upload(byte[] file) {
		return mvc.post()
			.uri("/api/price-library/imports")
			.multipart()
			.file(new MockMultipartFile("file", "devis.xlsx", null, file))
			.with(csrf())
			.with(TestUsers.user())
			.exchange();
	}

	/** An export of Esabora: the titles of its columns, the names it holds, its titles and totals. */
	private static byte[] quote(String number, List<Object[]> lines) throws Exception {
		try (XSSFWorkbook book = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
			Sheet header = book.createSheet("INFORMATIONS GÉNÉRALES");
			row(header, "Titre", "Numéro", "Date création", "Adresse chantier - titre", "Coefficient matériel",
					"Coefficient main d'oeuvre", "Taux main d'oeuvre");
			row(header, "CLIENT SECRET", number, "02/03/2026", "CLIENT SECRET", 1.3, 1.2, 33);
			Sheet content = book.createSheet("CONTENU DU DOCUMENT");
			row(content, "Type", "Désignation", "Quantité", "Prix unitaire", "Coefficient matériel", "Coefficient main d'oeuvre",
					"Taux main d'oeuvre", "M.O. unit.", "PV unit.", "Total", "Unité");
			row(content, "C", "Partie photovoltaïque");
			for (Object[] line : lines) {
				boolean study = String.valueOf(line[0]).startsWith("Études");
				row(content, "RL", line[0], line[2], line[3], 1.3, 1.2, study ? 55 : 33, line[4], line[5], 0, line[1]);
			}
			row(content, "T", "Total", 1, 99999, 1.3, 1.2, 33, 0, 99999, 99999, "");
			book.write(out);
			return out.toByteArray();
		}
	}

	private static void row(Sheet sheet, Object... values) {
		Row row = sheet.createRow(sheet.getPhysicalNumberOfRows());
		for (int i = 0; i < values.length; i++) {
			if (values[i] instanceof Number number) {
				row.createCell(i).setCellValue(number.doubleValue());
			}
			else {
				row.createCell(i).setCellValue(String.valueOf(values[i]));
			}
		}
	}

}
