package eu.gpefrance.tenders.collect.ted;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.math.BigDecimal;
import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.tender.AwardDetails;
import tools.jackson.databind.json.JsonMapper;

class TedAwardTests {

	@Test
	void readsOneWinnerPerLot() {
		var notice = JsonMapper.builder().build().readTree("""
				{"winner-identifier":["1862066-1-2-1","32933888304080"],
				 "winner-selection-status":["clos-nw","selec-w","selec-w"],
				 "contract-conclusion-date":["2026-12-15+01:00","2026-12-15+01:00"],
				 "winner-name":{"fra":["PARIS NORD ASSURANCES","COLAS FRANCE"]},
				 "tender-lot-identifier":["LOT-0002","LOT-0003"],
				 "tender-value-cur":["EUR"],"tender-value":["45947.4","108485"]}""");
		assertThat(TedNoticeParser.awards(notice))
			.extracting(AwardDetails::lotNumber, AwardDetails::winner, AwardDetails::winnerId, AwardDetails::amount,
					AwardDetails::awardedAt)
			.containsExactly(
					tuple("2", "PARIS NORD ASSURANCES", "1862066-1-2-1", new BigDecimal("45947.4"), LocalDate.of(2026, 12, 15)),
					tuple("3", "COLAS FRANCE", "32933888304080", new BigDecimal("108485"), LocalDate.of(2026, 12, 15)));
	}

}
