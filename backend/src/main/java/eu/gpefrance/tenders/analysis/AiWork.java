package eu.gpefrance.tenders.analysis;

import java.time.Instant;
import java.util.List;

/**
 * A work of the AI someone asked for, as followed on every page: running, or
 * ended a short while ago.
 * @param kind the kind of its calls (MEMOIR_SECTION...)
 * @param title what it works on, null when it works for nothing in particular
 * @param page where its result shows
 * @param done and total its steps, null when they are not counted
 * @param message why it stopped or waits
 * @param resumePath the request (POST) that takes it up again, null when it must be asked again from its page
 */
public record AiWork(String id, String kind, State state, String title, String page, Instant startedAt, Integer done,
		Integer total, String message, String resumePath) {

	public enum State {

		/** Not sent yet, or tried again later by itself. */
		WAITING, RUNNING, DONE, FAILED

	}

	/** A part of the application whose works are followed. */
	public interface Source {

		/** The works of this person still going on, and those ended since the given time. */
		List<AiWork> works(String user, Instant since);

	}

}
