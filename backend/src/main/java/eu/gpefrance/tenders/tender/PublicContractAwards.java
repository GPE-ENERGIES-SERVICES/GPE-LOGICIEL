package eu.gpefrance.tenders.tender;

import java.sql.Array;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Objects;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The contracts read from the DECP (see contract.DecpCollector), as awards of
 * « Marchés attribués ». Their id is negative, apart from those of the awards
 * recorded on tenders; they have no tender. A contract is won when its holder
 * has the SIREN of the company.
 */
@Component
class PublicContractAwards {

	private final JdbcTemplate jdbc;

	PublicContractAwards(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	List<AwardService.AwardResponse> all() {
		String siren = jdbc.queryForList("SELECT coalesce(siren, left(siret, 9)) FROM company_profile", String.class)
			.stream()
			.filter(Objects::nonNull)
			.findFirst()
			.orElse(null);
		return jdbc.query("""
				SELECT id, object, buyer_name, buyer_siret, department, cpv_code, activities, winner_id, winner_name,
				       amount, notified_on, offers_received
				FROM public_contract
				""", (row, index) -> {
			String winnerId = row.getString("winner_id");
			String winner = Objects.requireNonNullElse(row.getString("winner_name"),
					winnerId == null ? "Attributaire non indiqué" : "Entreprise " + winnerId);
			String buyer = Objects.requireNonNullElse(row.getString("buyer_name"),
					"Acheteur SIRET " + row.getString("buyer_siret"));
			String department = row.getString("department");
			return new AwardService.AwardResponse(-row.getLong("id"), null, row.getString("object"), buyer,
					department, null, department, marketType(row.getString("cpv_code")),
					activities(row.getArray("activities")), null, null, winner, null, row.getBigDecimal("amount"),
					row.getDate("notified_on").toLocalDate(), (Integer) row.getObject("offers_received"),
					TenderAward.Source.DECP, siren != null && winnerId != null && winnerId.startsWith(siren));
		});
	}

	/** When the contracts were last read, null before the first collection. */
	Instant updatedAt() {
		Timestamp last = jdbc.queryForObject("SELECT max(collected_at) FROM public_contract", Timestamp.class);
		return last == null ? null : last.toInstant();
	}

	/** Works for the CPV division 45, services from 50, supplies below. */
	static MarketType marketType(String cpv) {
		if (cpv == null || cpv.length() < 2) {
			return MarketType.WORKS;
		}
		int division = Integer.parseInt(cpv.substring(0, 2));
		return division == 45 ? MarketType.WORKS : division >= 50 ? MarketType.SERVICES : MarketType.SUPPLIES;
	}

	private static List<String> activities(Array array) throws SQLException {
		return array == null ? List.of() : List.of((String[]) array.getArray());
	}

}
