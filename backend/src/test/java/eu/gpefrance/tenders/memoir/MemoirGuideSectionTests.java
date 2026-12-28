package eu.gpefrance.tenders.memoir;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * A section gets only the part of the writing guide about it: the theme
 * nearest to its title, never the whole guide.
 */
class MemoirGuideSectionTests {

	private static final JsonNode GUIDE = JsonMapper.builder().build().readTree("""
			{"ton": "Phrases courtes, à la première personne du pluriel.",
			 "plan_habituel": ["1. Présentation", "2. Sécurité"],
			 "themes": [
			   {"theme": "Hygiène et sécurité", "a_dire": ["Plan particulier de sécurité", "Consignation"],
			    "formulations": [], "structure": ""},
			   {"theme": "Environnement et déchets", "a_dire": ["Tri des déchets sur chantier"],
			    "formulations": [], "structure": ""},
			   {"theme": "Moyens humains", "a_dire": ["Chef de chantier présent"], "formulations": [], "structure": ""}]}
			""");

	@Test
	void sendsTheThemeOfTheSection() {
		JsonNode part = MemoirGuides.forSection(GUIDE, "4.1 Hygiène et sécurité sur le chantier", null);

		assertThat(part.path("ton").asString()).startsWith("Phrases courtes");
		assertThat(part.path("themes")).hasSize(1);
		assertThat(part.path("themes").get(0).path("theme").asString()).isEqualTo("Hygiène et sécurité");
	}

	@Test
	void sendsOnlyTheToneWhenNoThemeIsNear() {
		assertThat(MemoirGuides.forSection(GUIDE, "Annexes", null).path("themes")).isEmpty();
	}

	@Test
	void findsThePartOfAModelUnderAnotherTitle() {
		String note = """
				{"themes": [{"theme": "Hygiène et sécurité", "titre": "Prévention des risques", "a_dire": ["Consignation"]},
				            {"theme": "Moyens humains", "titre": "Notre équipe", "a_dire": []}]}""";

		assertThat(MemoirGuides.nearestTitle(note, "Sécurité du personnel", null)).isEqualTo("Prévention des risques");
		assertThat(MemoirGuides.nearestTitle(null, "Sécurité", null)).isNull();
	}

	@Test
	void readsTheUsualOutline() {
		assertThat(MemoirGuides.usualOutline(GUIDE)).isEqualTo("1. Présentation\n2. Sécurité\n");
	}

}
