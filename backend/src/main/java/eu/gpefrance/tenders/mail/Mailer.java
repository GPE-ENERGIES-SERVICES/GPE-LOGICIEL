package eu.gpefrance.tenders.mail;

import java.nio.charset.StandardCharsets;
import java.util.Properties;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

/**
 * Sends a mail in plain text from the mailbox of the configuration: the only
 * way out of the application, for any feature that writes to someone. It knows
 * nothing of what it sends; when and to whom is up to the caller.
 */
@Component
public class Mailer {

	private static final Logger log = LoggerFactory.getLogger(Mailer.class);

	private final MailProperties properties;

	private final JavaMailSenderImpl sender = new JavaMailSenderImpl();

	public Mailer(MailProperties properties) {
		this.properties = properties;
		boolean secured = !properties.username().isBlank();
		sender.setHost(properties.host());
		sender.setPort(properties.port());
		sender.setDefaultEncoding(StandardCharsets.UTF_8.name());
		if (secured) {
			sender.setUsername(properties.username());
			sender.setPassword(properties.password());
		}
		Properties options = sender.getJavaMailProperties();
		options.put("mail.smtp.auth", secured);
		// The password never leaves in clear: encrypted from the start (465), or switched before it is sent.
		options.put("mail.smtp.ssl.enable", properties.port() == 465);
		options.put("mail.smtp.starttls.enable", secured);
		options.put("mail.smtp.starttls.required", secured && properties.port() != 465);
		options.put("mail.smtp.ssl.checkserveridentity", true);
		options.put("mail.smtp.connectiontimeout", 10_000);
		options.put("mail.smtp.timeout", 10_000);
		options.put("mail.smtp.writetimeout", 10_000);
	}

	public boolean ready() {
		return properties.ready();
	}

	/** @throws MailFailedException with the reason in plain words */
	public void send(String to, String subject, String text) {
		if (!ready()) {
			throw new MailFailedException("Aucune boîte d'envoi n'est configurée.");
		}
		SimpleMailMessage message = new SimpleMailMessage();
		message.setFrom(properties.sender());
		message.setTo(to);
		message.setSubject(subject);
		message.setText(text);
		try {
			sender.send(message);
		}
		catch (MailAuthenticationException ex) {
			throw failed("La boîte d'envoi refuse l'identifiant ou le mot de passe.", ex);
		}
		catch (MailSendException ex) {
			// A cause: the connection itself failed; none: the server refused the message.
			throw failed(ex.getCause() != null
					? "Le serveur de mail ne répond pas : vérifiez son adresse, son port et la connexion internet."
					: "Le serveur de mail a refusé le message : vérifiez l'adresse du destinataire et de l'expéditeur.", ex);
		}
		catch (MailException ex) {
			throw failed("Le mail n'est pas parti.", ex);
		}
	}

	private static MailFailedException failed(String reason, MailException cause) {
		log.warn("Mail not sent: {}", cause.toString());
		return new MailFailedException(reason);
	}

}
