package eu.gpefrance.tenders.mail;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** A mail that did not leave, with the reason shown to the user. */
public class MailFailedException extends ResponseStatusException {

	public MailFailedException(String reason) {
		super(HttpStatus.BAD_GATEWAY, reason);
	}

}
