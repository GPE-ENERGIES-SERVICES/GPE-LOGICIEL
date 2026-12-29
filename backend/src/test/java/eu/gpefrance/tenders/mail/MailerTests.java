package eu.gpefrance.tenders.mail;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;

/** The mails against a small SMTP server of this computer. */
class MailerTests {

	@Test
	void sendsAMail() throws Exception {
		try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
			CompletableFuture<String> received = CompletableFuture.supplyAsync(() -> talk(server));

			mailer(server.getLocalPort(), "").send("marie@gpe.test", "Rappel", "Décennale à renouveler");

			assertThat(received.get(10, TimeUnit.SECONDS)).contains("RCPT TO:<marie@gpe.test>", "Subject: Rappel");
		}
	}

	@Test
	void neverSendsThePasswordToAServerThatDoesNotEncrypt() throws Exception {
		try (ServerSocket server = new ServerSocket(0, 1, InetAddress.getLoopbackAddress())) {
			CompletableFuture<String> received = CompletableFuture.supplyAsync(() -> talk(server));

			assertThatThrownBy(() -> mailer(server.getLocalPort(), "gpe").send("marie@gpe.test", "Rappel", "x"))
				.isInstanceOf(MailFailedException.class);

			assertThat(received.get(10, TimeUnit.SECONDS)).doesNotContain("AUTH", "MAIL FROM");
		}
	}

	@Test
	void saysWhyInPlainWords() throws Exception {
		int closed;
		try (ServerSocket server = new ServerSocket(0)) {
			closed = server.getLocalPort();
		}
		assertThatThrownBy(() -> mailer(closed, "").send("marie@gpe.test", "Rappel", "x"))
			.hasMessageContaining("ne répond pas");
		assertThatThrownBy(() -> new Mailer(new MailProperties("", 587, "", "", "", "")).send("a@b.fr", "x", "x"))
			.hasMessageContaining("Aucune boîte d'envoi");
	}

	private static Mailer mailer(int port, String username) {
		return new Mailer(new MailProperties("127.0.0.1", port, username, "test", "logiciel@gpe.test", ""));
	}

	/** Answers yes to everything, and returns what it was told. */
	private static String talk(ServerSocket server) {
		StringBuilder told = new StringBuilder();
		try (Socket socket = server.accept();
				BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream()));
				PrintStream out = new PrintStream(socket.getOutputStream(), true)) {
			out.print("220 test\r\n");
			boolean data = false;
			for (String line = in.readLine(); line != null; line = in.readLine()) {
				told.append(line).append('\n');
				if (data && !line.equals(".")) {
					continue;
				}
				data = line.equals("DATA");
				out.print(data ? "354 go\r\n" : line.equals("QUIT") ? "221 bye\r\n" : "250 ok\r\n");
			}
		}
		catch (java.io.IOException ex) {
			told.append(ex);
		}
		return told.toString();
	}

}
