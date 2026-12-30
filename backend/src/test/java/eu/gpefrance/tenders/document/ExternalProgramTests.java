package eu.gpefrance.tenders.document;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class ExternalProgramTests {

	@Test
	void givesOnlyWhatAProgramNeedsToStart() {
		assertThat(ExternalProgram.of(List.of("any")).environment().keySet()).isNotEmpty()
			.allMatch(name -> name.toUpperCase()
				.matches("PATH|HOME|LANG|LC_ALL|TMPDIR|SYSTEMROOT|TEMP|TMP|PATHEXT|USERPROFILE|TESSDATA_PREFIX"));
	}

}
