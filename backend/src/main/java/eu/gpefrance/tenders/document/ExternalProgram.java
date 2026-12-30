package eu.gpefrance.tenders.document;

import java.util.List;
import java.util.Set;

/**
 * Starts a program that reads a file received from outside. It is given nothing
 * of the environment of the server, where the passwords and the keys are: a file
 * made to take control of the program finds none of them.
 */
final class ExternalProgram {

	private static final Set<String> KEPT = Set.of("PATH", "HOME", "LANG", "LC_ALL", "TMPDIR",
			// Windows, for the developers
			"SYSTEMROOT", "TEMP", "TMP", "PATHEXT", "USERPROFILE", "TESSDATA_PREFIX");

	private ExternalProgram() {
	}

	static ProcessBuilder of(List<String> command) {
		ProcessBuilder builder = new ProcessBuilder(command);
		builder.environment().keySet().removeIf(name -> !KEPT.contains(name.toUpperCase(java.util.Locale.ROOT)));
		return builder;
	}

}
