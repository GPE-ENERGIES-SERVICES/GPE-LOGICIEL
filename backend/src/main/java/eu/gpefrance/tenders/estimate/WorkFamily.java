package eu.gpefrance.tenders.estimate;

import java.text.Normalizer;
import java.util.EnumSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The families of works of a photovoltaic job, recognised by plain code in the
 * words of a line, written differently in each price schedule. The first thing
 * a line names is what it sells: « Armoire électrique avec mise à la terre » is
 * a switchboard, « Mise à la terre de l'armoire » the earthing.
 */
enum WorkFamily {

	MODULE("Modules", true, "modules?\\b(?! de (porte|commande|communication))|panneaux? (photovolt|solaire|pv\\b)"),
	STRUCTURE("Structure et fixations", true,
			"supports?\\b(?! des? (chemins?|cables?|onduleurs?))|supportage|(systemes? )?d.integration|\\bstructures?\\b(?! sur toiture)|\\bplots?\\b|chassis|\\brails?\\b|fixations?|surimposition|\\bbacs? lestes?"),
	INVERTER("Onduleurs", true, "\\bonduleurs?\\b(?! (230|informatique|de secours))|\\bsun2000\\b"),
	CABLE_TRAY("Chemins de câbles", true,
			"(supports? des? )?chemins? de cables?|\\bcdc\\b|\\bgaines?\\b|\\bconduits?\\b|\\bconduites?\\b|cheminements?|goulottes?"),
	CABLE_AC("Câbles AC", true,
			"(cabl|canalisation|liaison|raccordement(?! (de |des |du )?(l'|la |le |les )?(armoires?|coffrets?|tableaux?|tgbt)\\b)|reseau).*?(\\bac\\b|\\bca\\b|courant alternatif|tgbt|\\btds?\\b|r2v|enedis|point de livraison)"),
	CABLE_DC("Câbles DC et connecteurs", true,
			"(cabl|canalisation|liaison|connecteur|chaine|reseau).*?(\\bdc\\b|\\bcc\\b|continu|solaire|photovolt|modules?|strings?|h1z2|jonction)|connecteurs?|\\bmc4\\b|\\bstrings?\\b|petit materiel"),
	EARTHING("Mise à la terre", true,
			"mises? a la terre|reseau de terre|(liaisons? )?equipotenti|\\bmalt\\b|barr?ettes? .*terre|(cables? de |fourniture )terre\\b"),
	SWITCHBOARD("Tableaux et protections", true,
			"\\btgbt\\b|\\bcoffrets?\\b|\\barmoires?\\b|\\btableaux?\\b|disjoncteurs?|parafoudres?|sectionneurs?|(equipements? de )?protections? (electriques?|du circuit)|\\bagcp\\b|\\btds?\\b"),
	EMERGENCY_STOP("Arrêt d'urgence", false,
			"(boutons? )?arrets? (d'?)?urgence|coupures?( electriques?)? d'?urgence|\\burgence|\\bbobines?\\b|\\bdar\\b|coupure pompier"),
	SUPERVISION("Supervision et comptage", false,
			"supervision|monitoring|datalogger|passerelle|smart ?logger|suivi (de|des) (production|performance)|dispositif de suivi|afficheur|telesuivi|reseau (de )?(communication|entre)|communication|(cables? )?rs485|routeur|\\bgt[bc]\\b|optimisation|(sous.?)?compteur|comptage|acquisition|zero injection"),
	SIGNAGE("Signalétique et repérage", false,
			"signal(isation|etique)|marquage|identification des cables|reperage durable|affich(age|ette)|etiquet"),
	TRENCH("Tranchées", true, "tranchees?|terrassements?"),
	DUCT("Fourreaux", true, "fourreaux?"),
	DRAW_PIT("Chambres de tirage", true, "chambres? de tirage"),
	SHELTER("Abris et clôtures", true, "\\bshelter|\\babris?\\b|casquette|grillage|portes? d.acces|cloture|structure sur toiture"),
	ACCESS("Accès, levage et sécurité", true,
			"levage|nacelle|\\bengins?\\b|(equipements? )?protections? collectives?|ligne de vie|securisation|mise en (place )?(de la )?securite|equipements? de securite|tour d?.?acces|manutention|echelle|echafaud|garde.?corps"),
	SITE("Installation de chantier et déchets", true,
			"installations? (de|du) chantier|implantation|travaux prepar|preparation|mise en place du chantier|dechets|nettoyage|geodetection|\\brepli\\b"),
	STUDIES("Études et DOE", false,
			"\\betudes?\\b|plans? d.exec|\\bdoe\\b|\\bdossiers?\\b|\\bdiuo\\b|methodologi|\\bexe\\b|notes? de calcul"),
	CONSUEL("Consuel, contrôles et démarches", false,
			"consuel|(missions? )?bureau de controle|frais de controle|attestation|demarches? administratives?|demandes? .*(enedis|raccordement)|constat d.huissier"),
	TESTS("Essais, mise en service, formation", false,
			"\\bessais?\\b|mise en service|\\btests?\\b|\\breceptions?\\b|\\bopr\\b|\\bformations?\\b"),
	MAINTENANCE("Maintenance et garanties", false,
			"(contrat de )?maintenance|(extension de )?garanties?\\b|visite d.entretien|intervention supplementaire");

	/** The families a line of cabling may gather, « câblage, chemins de câbles, raccordement, mise à la terre ». */
	static final Set<WorkFamily> WIRING = EnumSet.of(CABLE_TRAY, CABLE_AC, CABLE_DC, EARTHING);

	/** Cabling as a whole, without saying which side of the inverters. */
	private static final Pattern CABLING = Pattern.compile("\\bcablages?\\b");

	/** What comes just before one more thing in a list; « des » would only say what the first one is for. */
	private static final Pattern LISTED = Pattern.compile("(^[^a-z]*|[,;+/:(-] ?|\\bet |y ?compris |\\byc |\\bavec )(les? |la |l')?$");

	private static final Pattern PART = Pattern.compile("\\bdisjoncteurs?\\b|\\bparafoudres?\\b|\\bsectionneurs?\\b");

	private static final Pattern BOARD = Pattern.compile(
			"\\btgbt\\b|\\bcoffrets?\\b|\\barmoires?\\b|\\btableaux?\\b|\\btds?\\b|\\bprotections?\\b|\\bagcp\\b");

	/** « Pose de la centrale photovoltaïque »: the labour of everything supplied on other lines. */
	private static final Pattern LAYING = Pattern.compile(
			"^[^a-z]*(pose|montage|main d'oeuvre)\\b.*?\\b(centrale|generateur|installation|systeme|champ|ensemble|equipements?|materiels?)\\b.*?(photovolt|solaire|\\bpv\\b)");

	/** Guarding the inverters is a door or a grille, neither an inverter nor work at height. */
	private static final Pattern GUARD = Pattern
		.compile("(securisation|protection|condamnation|verrouillage) d'acces (aux?|des?|a la|a l') ?(onduleurs?|coffrets?|armoires?|locaux|local)");

	private static final Pattern MARKS = Pattern.compile("\\p{M}+");

	final String label;

	/** Whether a lump sum of this family follows the power installed; otherwise it hardly moves with it. */
	final boolean scaled;

	private final Pattern words;

	WorkFamily(String label, boolean scaled, String words) {
		this.label = label;
		this.scaled = scaled;
		this.words = Pattern.compile(words);
	}

	/** @return the family named first by a line, null when its words say none */
	static WorkFamily of(String designation) {
		String text = plain(designation);
		if (GUARD.matcher(text).find()) {
			return null;
		}
		WorkFamily found = null;
		int first = Integer.MAX_VALUE;
		for (WorkFamily family : values()) {
			Matcher matcher = family.words.matcher(text);
			if (matcher.find() && matcher.start() < first) {
				found = family;
				first = matcher.start();
			}
		}
		return found;
	}

	/**
	 * The families a line of cabling gathers under one price, empty when it is
	 * not about cabling or names a single one.
	 */
	static Set<WorkFamily> wiring(String designation) {
		String text = plain(designation);
		WorkFamily first = of(designation);
		boolean cabling = CABLING.matcher(text).find();
		Set<WorkFamily> named = EnumSet.noneOf(WorkFamily.class);
		if (first != null && !WIRING.contains(first) || first == null && !cabling) {
			return named;
		}
		for (WorkFamily family : WIRING) {
			Matcher matcher = family.words.matcher(text);
			while (matcher.find()) {
				if (family == first || LISTED.matcher(text.substring(0, matcher.start())).find()) {
					named.add(family);
				}
			}
		}
		if (cabling && !named.contains(CABLE_AC) && !named.contains(CABLE_DC)) {
			named.add(CABLE_AC);
			named.add(CABLE_DC);
		}
		return named.size() < 2 ? EnumSet.noneOf(WorkFamily.class) : named;
	}

	/** A breaker alone is not the switchboards of a job. */
	static boolean isPart(String designation) {
		String text = plain(designation);
		return PART.matcher(text).find() && !BOARD.matcher(text).find();
	}

	static boolean isLaying(String designation) {
		return LAYING.matcher(plain(designation)).find();
	}

	/** Without case, accents nor invisible spaces (the quotes are full of them); « D.O.E. » is « doe ». */
	static String plain(String text) {
		return MARKS.matcher(Normalizer.normalize(text == null ? "" : text, Normalizer.Form.NFD))
			.replaceAll("")
			.toLowerCase(Locale.ROOT)
			.replace("œ", "oe")
			.replace('’', '\'')
			.replaceAll("(?<=\\b[a-z])\\.(?=[a-z]\\b)", "")
			.replaceAll("[\\s\\u200b\\u00a0]+", " ")
			.strip();
	}

}
