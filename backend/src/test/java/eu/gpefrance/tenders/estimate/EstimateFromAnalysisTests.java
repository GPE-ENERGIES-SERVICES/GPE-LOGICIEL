package eu.gpefrance.tenders.estimate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import eu.gpefrance.tenders.document.DocumentPageRepository;
import eu.gpefrance.tenders.document.OurLots;
import eu.gpefrance.tenders.estimate.EstimateFromAnalysis.Dpgf;

class EstimateFromAnalysisTests {

	@Test
	void pricesEachLotOfOursApartAndNoOther() {
		List<Dpgf> dpgf = List.of(new Dpgf(1L, "DPGF_Lot 1.xlsx"), new Dpgf(2L, "DPGF_Lot 09.xlsx"),
				new Dpgf(3L, "dce/DPGF_Lot 10-07-26.xlsx"));

		assertThat(EstimateFromAnalysis.byLot(dpgf, lots(dpgf, new Object[] { "1", "Démolition" },
				new Object[] { "LOT-0009", "Electricité - Cfo-Cfa" }, new Object[] { "10", "Photovoltaïque" })))
			.isEqualTo(Map.of("LOT-0009", List.of(2L), "10", List.of(3L)));
		// Lots unknown: everything in one estimate, as before.
		assertThat(EstimateFromAnalysis.byLot(dpgf, lots(dpgf))).isEqualTo(Map.of("", List.of(1L, 2L, 3L)));
	}

	private static OurLots lots(List<Dpgf> dpgf, Object[]... notice) {
		DocumentPageRepository pages = mock(DocumentPageRepository.class);
		when(pages.lots(any())).thenReturn(List.of(notice));
		List<String> names = dpgf.stream().map(Dpgf::fileName).toList();
		return OurLots.of(pages, 1L, names, names);
	}

}
