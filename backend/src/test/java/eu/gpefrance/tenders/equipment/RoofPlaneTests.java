package eu.gpefrance.tenders.equipment;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The degrees of the orientation are never those of the slope. */
class RoofPlaneTests {

	@ParameterizedTest
	@CsvSource(delimiter = '|', nullValues = "-", value = {
			"Pan Nord : 114 modules, azimut 180° (nord), inclinaison 16,3° | 114 | nord | 16.3",
			"Pan Sud : 276 modules, azimut 0° (sud), inclinaison 14,8° | 276 | sud | 14.8",
			"Pan Sud : 210 modules, orientation sud, inclinaison 10° | 210 | sud | 10",
			"Pan Est : 80 modules, orientation : sud-est, pente 12° | 80 | sud-est | 12",
			"Ombrière : 60 modules, inclinaison 5°, azimut -12,5° | 60 | - | 5",
			"Toiture terrasse : 40 modules, orientation 90° | 40 | - | -", "Pan unique, 8° | - | - | 8" })
	void readsAPlane(String text, Integer modules, String orientation, BigDecimal tilt) {
		assertThat(TechnicalChoiceService.Plane.of(text))
			.isEqualTo(new TechnicalChoiceService.Plane(modules, orientation, tilt));
	}

}
