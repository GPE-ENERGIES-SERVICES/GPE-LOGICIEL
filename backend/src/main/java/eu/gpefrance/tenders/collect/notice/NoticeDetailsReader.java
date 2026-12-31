package eu.gpefrance.tenders.collect.notice;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import eu.gpefrance.tenders.collect.boamp.TextCleaner;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Contact;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Criteria;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Criterion;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Fact;
import eu.gpefrance.tenders.collect.notice.NoticeDetails.Visit;
import tools.jackson.databind.JsonNode;

/**
 * Reads the contacts, the criteria, the visit and the conditions in the four
 * schemas of the BOAMP: eForms (also the one of TED), FNSimple, MAPA and DSP.
 */
final class NoticeDetailsReader {

	private static final String BUYER = "Acheteur";

	private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private static final Pattern LOT = Pattern.compile("^LOT-0*(\\d+)$");

	/** « Voir le règlement de consultation »: says nothing the user does not know. */
	private static final Pattern ELSEWHERE = Pattern.compile(
			"(?iUs)^(?:oui\\W+)?(?:(?:l[ae]s? |ces |l'ensemble des )?(?:critères?|éléments|certificats|conditions?|modalités|éléments|renseignements|justificatifs|informations|documents)(?: \\w+){0,3}? )?(?:sont |est )?(?:se )?(?:voir|cf|c\\.f|selon|suivant|renvoi|référer|reporter|consulter|confère|conférer|fixée?s?|listée?s?|conform\\w*|énoncée?s?|indiquée?s?|précisée?s?|prévue?s?|définie?s?|détaillée?s?|mentionnée?s?|dans)\\b.*(?:r[eè]glement|\\bR\\.?P?C\\b|\\bDCE\\b|\\bCC[AT]P\\b|documents?|dossier|pi[eè]ces|cahier|annexe).*");

	private static final Pattern VISIT = Pattern.compile("(?i)\\bvisites?\\b");

	private static final Pattern VISIT_OF_THE_SITE = Pattern.compile(
			"(?i)obligatoire|facultati|recommand|conseill|rendez-vous|attestation|certificat de visite|visites? (?:du |des |de |d'|sur )?(?:site|lieux|place|installations)|visites? (?:est|sont|sera|seront|se |organis|possible|prévu|le \\d)");

	/** The visits that are the work itself: maintenance, checks, medicine. */
	private static final Pattern OTHER_VISIT = Pattern.compile(
			"(?i)visites? (?:médical|périodiqu|préventiv|annuel|de maintenance|de contrôle|d'entretien|de surveillance|à domicile|guidé|virtuel|de musée)|contre-visite");

	private static final Pattern MANDATORY_VISIT = Pattern.compile(
			"visite[^.\\n]{0,120}obligatoire|obligatoire[^.\\n]{0,80}visite");

	private static final Pattern NOT_MANDATORY = Pattern.compile("(?:non|pas|sans être)[ -](?:\\S+ )?obligatoire|aucune visite");

	/** « Valeur technique  Le critère sera apprécié… », « Prix : … »: the name of the criterion, then its detail. */
	private static final Pattern NAMED_CRITERION = Pattern.compile(
			"(?s)^\\s*(?:\\d+\\s*[-.)°/]\\s*)?(\\p{Lu}[^:\\n.;]{2,70}?)\\s*(?:\\s:|:|\\n|\\s{2,}|(?=\\sLes? critères?\\b))\\s*(\\S.*)$");

	private static final Pattern SENTENCES = Pattern.compile("(?<=[.!?;])\\s+(?=\\p{Lu}|-)|\\n+");

	private NoticeDetailsReader() {
	}

	/** @param donnees the full notice, as the BOAMP gives it; {@link NoticeDetails#NONE} when it is not a call */
	static NoticeDetails read(JsonNode donnees) {
		for (JsonNode notice : donnees.path("EFORMS").values()) {
			return eforms(notice);
		}
		for (Map.Entry<String, JsonNode> schema : donnees.properties()) {
			JsonNode notice = schema.getValue();
			// A rectification only gives what changes: the call before it is read.
			if (notice.path("initial").isObject()) {
				return switch (schema.getKey()) {
					case "FNSimple" -> simple(notice);
					case "MAPA" -> adapted(notice);
					case "DSP" -> concession(notice);
					default -> NoticeDetails.NONE;
				};
			}
		}
		return NoticeDetails.NONE;
	}

	// eForms

	static NoticeDetails eforms(JsonNode notice) {
		List<JsonNode> lots = list(notice.get("cac:ProcurementProjectLot"));
		JsonNode project = notice.path("cac:ProcurementProject");
		Lots facts = new Lots(lots);

		facts.add("Durée", lot -> duration(lot.path("cac:ProcurementProject").path("cac:PlannedPeriod")));
		facts.add("Reconduction", lot -> renewal(lot.path("cac:ProcurementProject").path("cac:ContractExtension")));
		facts.add("Options",
				lot -> prose(lot.path("cac:ProcurementProject").path("cac:ContractExtension").get("cbc:OptionsDescription")));
		facts.add("Montant maximum", lot -> money(find(lot.path("cac:ProcurementProject"), "efbc:FrameworkMaximumAmount")));
		facts.add("Variantes", lot -> switch (Objects.toString(
				text(lot.path("cac:TenderingTerms").get("cbc:VariantConstraintCode")), "")) {
			case "allowed" -> "Autorisées";
			case "required" -> "Obligatoires";
			case "not-allowed" -> "Non autorisées";
			default -> null;
		});
		facts.add("Questions jusqu'au",
				lot -> day(lot.path("cac:TenderingProcess").path("cac:AdditionalInformationRequestPeriod").get("cbc:EndDate")));
		facts.add("Offre valable",
				lot -> measure(lot.path("cac:TenderingTerms").path("cac:TenderValidityPeriod").get("cbc:DurationMeasure")));
		facts.add("Candidature", lot -> selection(lot.path("cac:TenderingTerms")));
		facts.add("Groupement", lot -> proses(lot.path("cac:TenderingTerms").get("cac:TendererQualificationRequest"),
				request -> prose(request.get("cbc:CompanyLegalForm"))));
		facts.add("Conditions d'exécution", lot -> proses(lot.path("cac:TenderingTerms").get("cac:ContractExecutionRequirement"),
				requirement -> prose(requirement.get("cbc:Description"))));
		facts.add("Garantie", lot -> proses(lot.path("cac:TenderingTerms").get("cac:RequiredFinancialGuarantee"),
				guarantee -> prose(guarantee.get("cbc:Description"))));
		facts.add("Paiement", lot -> proses(lot.path("cac:TenderingTerms").get("cac:PaymentTerms"),
				terms -> prose(terms.get("cbc:Note"))));
		String limit = text(notice.path("cac:TenderingTerms").path("cac:LotDistribution").get("cbc:MaximumLotsSubmittedNumeric"));
		if (limit != null && limit.matches("\\d{1,4}") && Integer.parseInt(limit) > 0 && Integer.parseInt(limit) < lots.size()) {
			facts.whole("Lots par candidat", limit + " au plus");
		}
		// Many buyers write their instructions in the description of the place or of the procedure.
		String note = joined(Stream.concat(
				Stream.of(prose(project.get("cbc:Note")), prose(notice.path("cac:TenderingProcess").get("cbc:Description"))),
				list(project.get("cac:RealizedLocation")).stream().map(place -> prose(place.get("cbc:Description")))).toList());
		facts.whole("Informations complémentaires", note);
		facts.add("Précisions", lot -> {
			JsonNode own = lot.path("cac:ProcurementProject");
			return joined(Stream.concat(Stream.of(prose(own.get("cbc:Note"))),
					list(own.get("cac:RealizedLocation")).stream().map(place -> prose(place.get("cbc:Description"))))
				.filter(text -> text != null && (note == null || !note.contains(text)))
				.toList());
		});

		Map<String, String> contents = new LinkedHashMap<>();
		if (lots.size() > 1) {
			String description = prose(project.get("cbc:Description"));
			for (int i = 0; i < lots.size(); i++) {
				JsonNode own = lots.get(i).path("cac:ProcurementProject");
				content(contents, facts.numbers.get(i), prose(own.get("cbc:Description")), prose(own.get("cbc:Name")), description);
			}
		}
		return new NoticeDetails(eformsContacts(notice, lots), visit(notice, null),
				facts.group(NoticeDetailsReader::eformsCriteria).entrySet().stream()
					.map(group -> new Criteria(group.getValue(), group.getKey().items(), group.getKey().text()))
					.toList(),
				facts.facts, contents);
	}

	private static Criteria eformsCriteria(JsonNode lot) {
		List<Criterion> items = new ArrayList<>();
		List<String> texts = new ArrayList<>();
		for (JsonNode terms : list(lot.path("cac:TenderingTerms").get("cac:AwardingTerms"))) {
			for (JsonNode criterion : list(terms.get("cac:AwardingCriterion"))) {
				texts.add(prose(criterion.get("cbc:CalculationExpression")));
				for (JsonNode item : list(criterion.get("cac:SubordinateAwardingCriterion"))) {
					String type = switch (Objects.toString(text(item.get("cbc:AwardingCriterionTypeCode")), "")) {
						case "price" -> "Prix";
						case "cost" -> "Coût";
						default -> "Qualité";
					};
					String name = prose(item.get("cbc:Name"));
					String detail = prose(item.get("cbc:Description"));
					// Many buyers write the name in the description: short and not a sentence, it is the name.
					if (name == null && detail != null && detail.length() <= 90 && !detail.matches("(?is)(l[ae]s? |l['’]).*")) {
						name = detail;
					}
					String own = Objects.equals(name, detail) ? null : detail;
					Matcher named = NAMED_CRITERION.matcher(Objects.toString(text(item.get("cbc:Description")), ""));
					if (named.matches() && (name == null || name.equals(detail))) {
						name = TextCleaner.cleanLine(named.group(1));
						own = TextCleaner.clean(TextCleaner.clean(named.group(2)));
					}
					items.add(new Criterion(name == null ? type : name, own, eformsWeight(item)));
				}
			}
		}
		String text = joined(texts);
		return items.isEmpty() && text == null ? null : new Criteria(List.of(), items, text);
	}

	private static String eformsWeight(JsonNode criterion) {
		for (JsonNode parameter : all(criterion, "efac:AwardCriterionParameter")) {
			String value = figure(parameter.get("efbc:ParameterNumeric"));
			String unit = Objects.toString(text(parameter.get("efbc:ParameterCode")), "");
			// The other parameters are thresholds and maximum passes, not weights.
			if (value != null && !value.equals("0") && unit.matches("(per|poi|dec)-(exa|mid).*|ord-imp")) {
				return unit.startsWith("per") ? value + " %"
						: unit.startsWith("poi") ? value + " points" : unit.equals("ord-imp") ? "n° " + value : value;
			}
		}
		return null;
	}

	private static List<Contact> eformsContacts(JsonNode notice, List<JsonNode> lots) {
		Map<String, JsonNode> parties = new LinkedHashMap<>();
		for (JsonNode organization : all(notice, "efac:Organization")) {
			Stream.concat(list(organization.get("efac:Company")).stream(), list(organization.get("efac:TouchPoint")).stream())
				.forEach(party -> parties.putIfAbsent(text(party.path("cac:PartyIdentification").get("cbc:ID")), party));
		}
		// By organization, its first role: the buyer usually also answers and receives the offers.
		Map<String, String> roles = new LinkedHashMap<>();
		for (JsonNode buyer : list(notice.get("cac:ContractingParty"))) {
			role(roles, BUYER, buyer.path("cac:Party").path("cac:PartyIdentification"));
		}
		for (JsonNode lot : lots) {
			JsonNode terms = lot.path("cac:TenderingTerms");
			role(roles, "Renseignements", terms.path("cac:AdditionalInformationParty").path("cac:PartyIdentification"));
			role(roles, "Retrait du DCE", terms.path("cac:DocumentProviderParty").path("cac:PartyIdentification"));
			role(roles, "Dépôt des offres", terms.path("cac:TenderRecipientParty").path("cac:PartyIdentification"));
		}
		List<Contact> contacts = new ArrayList<>();
		roles.forEach((id, role) -> {
			JsonNode party = parties.get(id);
			if (party != null) {
				JsonNode address = party.path("cac:PostalAddress");
				JsonNode contact = party.path("cac:Contact");
				add(contacts, role, line(party.path("cac:PartyName").get("cbc:Name")), line(contact.get("cbc:Name")),
						address(address.get("cbc:StreetName"), address.get("cbc:AdditionalStreetName"),
								address.get("cbc:PostalZone"), address.get("cbc:CityName")),
						line(contact.get("cbc:Telephone")), line(contact.get("cbc:ElectronicMail")),
						line(party.get("cbc:WebsiteURI")));
			}
		});
		return contacts;
	}

	private static void role(Map<String, String> roles, String role, JsonNode identification) {
		String id = text(identification.get("cbc:ID"));
		if (id != null) {
			roles.putIfAbsent(id, role);
		}
	}

	private static String renewal(JsonNode extension) {
		String times = text(extension.get("cbc:MaximumNumberNumeric"));
		String detail = prose(extension.path("cac:Renewal").path("cac:Period").get("cbc:Description"));
		if (times == null || times.equals("0")) {
			return detail;
		}
		return "%s fois au plus%s".formatted(times, detail == null ? "" : ". " + detail);
	}

	private static String selection(JsonNode terms) {
		List<String> texts = new ArrayList<>();
		for (JsonNode criterion : all(terms, "efac:SelectionCriteria")) {
			texts.add(prose(criterion.get("cbc:Name")));
			texts.add(prose(criterion.get("cbc:Description")));
		}
		for (JsonNode request : list(terms.get("cac:TendererQualificationRequest"))) {
			texts.add(prose(request.get("cbc:Description")));
			list(request.get("cac:SpecificTendererRequirement")).forEach(one -> texts.add(prose(one.get("cbc:Description"))));
		}
		return joined(texts);
	}

	// APProch

	/** A purchase project of the State: no notice yet, only what it plans. */
	static NoticeDetails project(JsonNode project) {
		Lots facts = new Lots(List.of());
		String months = figure(project.get("duree_previsionnelle_du_marche"));
		facts.whole("Durée", months == null || months.equals("0") ? null : months + " mois");
		facts.whole("Montant", prose(project.get("montant_estime_du_marche")));
		return new NoticeDetails(List.of(), null, List.of(), facts.facts, Map.of());
	}

	// FNSimple

	private static NoticeDetails simple(JsonNode notice) {
		JsonNode buyer = notice.path("organisme");
		JsonNode call = notice.path("initial");
		JsonNode communication = call.path("communication");
		JsonNode procedure = call.path("procedure");
		JsonNode market = call.path("natureMarche");
		JsonNode more = call.path("informComplementaire");
		List<Contact> contacts = new ArrayList<>();
		add(contacts, BUYER, line(buyer.get("nomOfficiel")), line(communication.get("nomContact")),
				address(null, null, buyer.get("cp"), buyer.get("ville")), line(communication.get("telContact")),
				line(communication.get("adresseMailContact")), null);
		String months = figure(market.get("dureeMois"));
		JsonNode range = market.path("valeurEstimee").path("fourchette");
		Lots facts = new Lots(List.of());
		facts.whole("Durée", months == null ? null : months + " mois");
		facts.whole("Montant", range(money(range.get("valeurBasse")), money(range.get("valeurHaute"))));
		facts.whole("Groupement de commandes", prose(find(buyer.path("grpCommandes"), "grpCoordonnateur")));
		facts.whole("Aptitude à exercer", prose(procedure.get("capaciteExercice")));
		facts.whole("Capacité financière", prose(procedure.get("capaciteEcoFin")));
		facts.whole("Capacité technique", prose(procedure.get("capaciteTech")));
		facts.whole("Variantes", procedure.path("variantes").has("oui") ? "Autorisées" : null);
		facts.whole("Informations complémentaires", prose(more.get("autresInformComplementaire")));
		String criteria = prose(procedure.get("criteresAttrib"));
		return new NoticeDetails(contacts, visit(notice, find(more, "visiteDetail")),
				criteria == null ? List.of() : List.of(new Criteria(List.of(), List.of(), criteria)), facts.facts, Map.of());
	}

	// MAPA

	private static NoticeDetails adapted(JsonNode notice) {
		JsonNode call = notice.path("initial");
		List<Contact> contacts = new ArrayList<>();
		party(contacts, BUYER, notice.path("organisme"));
		JsonNode others = call.path("adressesComplt");
		party(contacts, "Renseignements administratifs", others.path("admOuTech").path("adm"));
		party(contacts, "Renseignements techniques", others.path("admOuTech").path("tech"));
		party(contacts, "Renseignements", others.path("rensComplementaires"));
		party(contacts, "Retrait du DCE", others.path("document"));
		party(contacts, "Dépôt des offres", others.path("envoi"));
		JsonNode conditions = call.path("conditions");
		Lots facts = new Lots(List.of());
		facts.whole("Durée", length(call.path("duree")));
		facts.whole("Quantités", prose(call.path("caracteristiques").get("quantites")));
		facts.whole("Offre valable", length(call.path("delais").path("validite")));
		facts.whole("Garantie", prose(conditions.get("garanties")));
		facts.whole("Financement", prose(conditions.get("modFinancement")));
		facts.whole("Groupement", prose(conditions.get("formeJuridique")));
		facts.whole("À fournir", proses(call.path("justifications").get("justificationAutre"), NoticeDetailsReader::prose));
		facts.whole("Variantes", call.path("caracteristiques").path("variantes").has("oui") ? "Autorisées" : null);
		facts.whole("Informations complémentaires", joined(Stream.concat(
				Stream.of(prose(call.path("renseignements").get("rensgComplt")), prose(call.get("infosSup"))),
				call.path("infosSup").properties().stream().map(info -> prose(info.getValue()))).toList()));
		List<Criterion> criteria = new ArrayList<>();
		for (JsonNode criterion : list(call.path("criteres").get("criterePondere"))) {
			String label = line(criterion.get("critere"));
			String weight = figure(criterion.get("criterePCT"));
			if (label != null) {
				criteria.add(new Criterion(label, null, weight == null || weight.equals("0") ? null : weight + " %"));
			}
		}
		for (JsonNode criterion : list(call.path("criteres").get("critereLibre"))) {
			String label = prose(criterion.isObject() && criterion.has("critere") ? criterion.get("critere") : criterion);
			if (label != null) {
				criteria.add(new Criterion(label, null, null));
			}
		}
		return new NoticeDetails(contacts, visit(notice, null),
				criteria.isEmpty() ? List.of() : List.of(new Criteria(List.of(), criteria, null)), facts.facts, Map.of());
	}

	// DSP

	private static NoticeDetails concession(JsonNode notice) {
		JsonNode call = notice.path("initial");
		List<Contact> contacts = new ArrayList<>();
		party(contacts, BUYER, notice.path("organisme"));
		party(contacts, "Renseignements", call.path("communication").path("infosCompl").path("adresseInfosCompl"));
		JsonNode market = call.path("descriptionMarche");
		List<JsonNode> lots = list(market.has("lots") ? market.path("lots").get("lot") : market.get("lot"));
		JsonNode situation = call.path("situation");
		Lots facts = new Lots(lots);
		facts.add("Durée", lot -> length(lot.path("dureeLot")));
		facts.whole("Aptitude à exercer", prose(situation.get("situationPropre")));
		facts.whole("Capacité financière",
				joined(Stream.of("capaEcoFiInfo", "capaEcoFiMin").map(key -> prose(situation.get(key))).toList()));
		facts.whole("Capacité technique",
				joined(Stream.of("capaTechInfo", "capaTechMin").map(key -> prose(situation.get(key))).toList()));
		facts.whole("Conditions d'exécution", prose(situation.get("executionMarche")));
		facts.whole("Informations complémentaires", prose(call.get("infoCompl")));
		List<Criteria> criteria = facts.group(lot -> proses(lot.path("criteres").get("critere"), NoticeDetailsReader::prose))
			.entrySet()
			.stream()
			.map(group -> new Criteria(group.getValue(), List.of(), group.getKey()))
			.toList();
		return new NoticeDetails(contacts, visit(notice, null), criteria, facts.facts, Map.of());
	}

	/** A party of the MAPA and DSP schemas. */
	private static void party(List<Contact> contacts, String role, JsonNode party) {
		JsonNode street = party.path("adr").path("voie");
		JsonNode person = party.has("correspondantPRM") ? party.path("correspondantPRM") : party.path("PersonnePhysique");
		String name = Stream.of("acheteurPublic", "nomOfficiel", "PersonneMorale")
			.map(key -> line(party.get(key)))
			.filter(Objects::nonNull)
			.findFirst()
			.orElse(null);
		JsonNode coordinates = party.path("coord");
		add(contacts, role, name, words(person.get("pren"), person.get("nom")),
				comma(words(street.get("num"), street.get("typevoie"), street.get("nomvoie")),
						words(party.path("adr").get("cp"), party.path("adr").get("ville"))),
				line(coordinates.get("tel")), line(coordinates.get("mel")), line(coordinates.get("url")));
	}

	// The visit

	/** @param given the field of the schema for it, when it has one */
	private static Visit visit(JsonNode notice, JsonNode given) {
		String text = prose(given);
		if (text == null) {
			List<String> texts = new ArrayList<>();
			collect(notice, texts);
			Set<String> found = new LinkedHashSet<>();
			for (String one : texts) {
				String cleaned = VISIT.matcher(one).find() ? TextCleaner.clean(TextCleaner.clean(one)) : null;
				if (cleaned == null) {
					continue;
				}
				for (String sentence : SENTENCES.split(cleaned)) {
					if (VISIT.matcher(sentence).find() && VISIT_OF_THE_SITE.matcher(sentence).find()
							&& !OTHER_VISIT.matcher(sentence).find()) {
						found.add(sentence.strip());
					}
				}
			}
			text = found.isEmpty() ? null : found.stream().limit(3).collect(Collectors.joining("\n"));
		}
		if (text == null) {
			return null;
		}
		// Mandatory for some lots only is mandatory: the text says which.
		boolean required = SENTENCES.splitAsStream(text)
			.map(sentence -> sentence.toLowerCase(Locale.ROOT))
			.anyMatch(sentence -> MANDATORY_VISIT.matcher(sentence).find() && !NOT_MANDATORY.matcher(sentence).find());
		return new Visit(required, text);
	}

	// Common

	/** The facts of the lots: said once when every lot has the same, otherwise with the lots concerned. */
	private static final class Lots {

		private final List<JsonNode> lots;

		private final List<String> numbers = new ArrayList<>();

		private final List<Fact> facts = new ArrayList<>();

		Lots(List<JsonNode> lots) {
			this.lots = lots;
			for (JsonNode lot : lots) {
				String id = Objects.requireNonNullElse(text(lot.has("numLot") ? lot.get("numLot") : lot.get("cbc:ID")),
						String.valueOf(numbers.size() + 1));
				Matcher eforms = LOT.matcher(id.strip());
				numbers.add(eforms.matches() ? eforms.group(1) : id.strip());
			}
		}

		void whole(String label, String text) {
			if (text != null) {
				facts.add(new Fact(label, List.of(), text));
			}
		}

		void add(String label, Function<JsonNode, String> read) {
			group(read).forEach((text, concerned) -> facts.add(new Fact(label, concerned, text)));
		}

		<T> Map<T, List<String>> group(Function<JsonNode, T> read) {
			Map<T, List<String>> groups = new LinkedHashMap<>();
			for (int i = 0; i < lots.size(); i++) {
				T value = read.apply(lots.get(i));
				if (value != null) {
					groups.computeIfAbsent(value, key -> new ArrayList<>()).add(numbers.get(i));
				}
			}
			groups.replaceAll((value, concerned) -> concerned.size() == lots.size() ? List.of() : List.copyOf(concerned));
			return groups;
		}

	}

	private static void content(Map<String, String> contents, String number, String description, String title,
			String whole) {
		if (description != null && !description.equals(title) && !description.equals(whole)) {
			contents.put(number, description);
		}
	}

	private static void add(List<Contact> contacts, String role, String name, String person, String address, String phone,
			String email, String website) {
		Contact contact = new Contact(role, name, Objects.equals(person, name) ? null : person, address, phone, email, website);
		boolean said = contacts.stream()
			.anyMatch(other -> (phone == null || phone.equals(other.phone())) && (email == null || email.equals(other.email()))
					&& (address == null || address.equals(other.address())));
		if (!said && (phone != null || email != null || address != null)) {
			contacts.add(contact);
		}
	}

	private static String duration(JsonNode period) {
		String length = measure(period.get("cbc:DurationMeasure"));
		if (length == null) {
			length = prose(period.get("cbc:Description"));
		}
		String from = day(period.get("cbc:StartDate"));
		String to = day(period.get("cbc:EndDate"));
		String dates = from != null && to != null ? "du " + from + " au " + to
				: from != null ? "à partir du " + from : to != null ? "jusqu'au " + to : null;
		return comma(length, dates);
	}

	/** A length in the MAPA and DSP schemas. */
	private static String length(JsonNode duration) {
		String months = figure(duration.get("nbMois"));
		String days = figure(duration.get("nbJours"));
		String from = day(duration.has("dateDebutPrestation") ? duration.get("dateDebutPrestation") : duration.get("dateACompterDu"));
		String to = day(duration.get("dateJusquau"));
		return comma(months == null ? null : months + " mois", days == null ? null : days + " jours",
				from == null ? null : "à partir du " + from, to == null ? null : "jusqu'au " + to,
				prose(duration.get("txtLibre")));
	}

	private static String measure(JsonNode node) {
		String value = figure(node);
		if (value == null || value.equals("0")) {
			return null;
		}
		boolean one = value.equals("1");
		String unit = switch (Objects.toString(text(node.get("@unitCode")), "")) {
			case "DAY" -> one ? "jour" : "jours";
			case "WEEK" -> one ? "semaine" : "semaines";
			case "MONTH" -> "mois";
			case "YEAR" -> one ? "an" : "ans";
			default -> null;
		};
		return unit == null ? null : value + " " + unit;
	}

	private static String day(JsonNode node) {
		String value = text(node);
		try {
			return value == null || value.length() < 10 ? null : LocalDate.parse(value.substring(0, 10)).format(DAY);
		}
		catch (DateTimeParseException ex) {
			return null;
		}
	}

	private static String money(JsonNode node) {
		String value = figure(node);
		return value == null || value.equals("0") ? null
				: NumberFormat.getInstance(Locale.FRANCE).format(new BigDecimal(value.replace(',', '.'))) + " €";
	}

	private static String range(String low, String high) {
		return low != null && high != null ? "de " + low + " à " + high
				: low != null ? "à partir de " + low : high != null ? "jusqu'à " + high : null;
	}

	/** A number without its useless decimals, with a comma; null when it is not one. */
	private static String figure(JsonNode node) {
		String value = text(node);
		if (value == null) {
			return null;
		}
		String plain = value.replaceAll("[\\s%]", "").replace(',', '.');
		return plain.matches("\\d{1,15}(\\.\\d{1,10})?")
				? new BigDecimal(plain).stripTrailingZeros().toPlainString().replace('.', ',') : null;
	}

	private static String address(JsonNode street, JsonNode more, JsonNode zip, JsonNode city) {
		return comma(line(street), line(more), words(zip, city));
	}

	private static String words(JsonNode... parts) {
		String joined = Stream.of(parts).map(NoticeDetailsReader::line).filter(Objects::nonNull).collect(Collectors.joining(" "));
		return joined.isEmpty() ? null : joined;
	}

	private static String comma(String... parts) {
		String joined = Stream.of(parts).filter(Objects::nonNull).collect(Collectors.joining(", "));
		return joined.isEmpty() ? null : joined;
	}

	private static String joined(List<String> texts) {
		String joined = texts.stream().filter(Objects::nonNull).distinct().collect(Collectors.joining("\n"));
		return joined.isEmpty() ? null : joined;
	}

	private static String proses(JsonNode nodes, Function<JsonNode, String> read) {
		return joined(list(nodes).stream().map(read).toList());
	}

	private static String line(JsonNode node) {
		return TextCleaner.cleanLine(text(node));
	}

	/** A text worth reading; null when it only sends to the documents. Some buyers escape their tags twice. */
	private static String prose(JsonNode node) {
		String text = TextCleaner.clean(TextCleaner.clean(text(node)));
		return text == null || !text.matches("(?s).*[\\p{L}\\d].*") || text.matches("(?i)x+|sans objet\\.?|néant\\.?|non|oui|aucune?\\.?")
				|| text.length() < 160 && ELSEWHERE.matcher(text).matches() ? null : text;
	}

	private static String text(JsonNode node) {
		if (node == null || node.isNull() || node.isMissingNode()) {
			return null;
		}
		if (node.isObject()) {
			return text(node.get("#text"));
		}
		if (node.isArray()) {
			return node.values().stream().map(NoticeDetailsReader::text).filter(Objects::nonNull).findFirst().orElse(null);
		}
		String value = node.asString();
		return value.isBlank() ? null : value;
	}

	private static List<JsonNode> list(JsonNode node) {
		return node == null || node.isNull() || node.isMissingNode() ? List.of()
				: node.isArray() ? List.copyOf(node.values()) : List.of(node);
	}

	private static JsonNode find(JsonNode root, String key) {
		return all(root, key).stream().findFirst().orElse(null);
	}

	private static List<JsonNode> all(JsonNode root, String key) {
		List<JsonNode> found = new ArrayList<>();
		if (root.isObject()) {
			root.properties().forEach(property -> found.addAll(
					property.getKey().equals(key) ? list(property.getValue()) : all(property.getValue(), key)));
		}
		else if (root.isArray()) {
			root.values().forEach(child -> found.addAll(all(child, key)));
		}
		return found;
	}

	private static void collect(JsonNode node, List<String> texts) {
		if (node.isString()) {
			texts.add(node.stringValue());
		}
		else {
			node.values().forEach(child -> collect(child, texts));
		}
	}

}
