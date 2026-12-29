package eu.gpefrance.tenders.mail;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * The mailbox of the application; no mail is sent without a host.
 * @param from sender shown, the user name when empty
 * @param appUrl address of the application, for the links of the mails
 */
@ConfigurationProperties("mail")
public record MailProperties(@DefaultValue("") String host, @DefaultValue("587") int port,
		@DefaultValue("") String username, @DefaultValue("") String password, @DefaultValue("") String from,
		@DefaultValue("http://localhost:3000") String appUrl) {

	boolean ready() {
		return !host.isBlank() && !sender().isBlank();
	}

	/** The full address of a page, for a link in a mail. */
	public String link(String path) {
		return appUrl.replaceAll("/+$", "") + path;
	}

	String sender() {
		return from.isBlank() ? username : from;
	}

	/** Never writes the password. */
	@Override
	public String toString() {
		return "MailProperties[host=" + host + ", port=" + port + "]";
	}

}
