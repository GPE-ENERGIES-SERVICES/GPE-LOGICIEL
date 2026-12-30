package eu.gpefrance.tenders.user;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import java.time.Instant;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

import eu.gpefrance.tenders.TestcontainersConfiguration;
import eu.gpefrance.tenders.mail.Mailer;

/** Three passwords at most, the forgotten password and the code by mail. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AccountAccessTests {

	private static final String MARIE = "marie@gpe.test";

	private static final String PASSWORD = "un-mot-de-passe-solide";

	private static final String NEW_PASSWORD = "un-nouveau-mot-de-passe";

	@Autowired
	private MockMvcTester mvc;

	@Autowired
	private AppUserRepository users;

	@Autowired
	private PasswordEncoder passwordEncoder;

	@Autowired
	private JdbcTemplate jdbc;

	@MockitoBean
	private Mailer mailer;

	@BeforeEach
	void createUser() {
		jdbc.execute("TRUNCATE tender_follow, alert, app_user, login_attempt RESTART IDENTITY CASCADE");
		users.save(new AppUser(MARIE, "Marie Durand", passwordEncoder.encode(PASSWORD), Role.USER, Instant.now()));
		given(mailer.ready()).willReturn(true);
	}

	@Test
	void locksTheAddressAfterThreeWrongPasswords() {
		assertThat(login(MARIE, "faux")).hasStatus(HttpStatus.UNAUTHORIZED).bodyText().contains("2 essais");
		assertThat(login(" MARIE@gpe.test", "faux")).hasStatus(HttpStatus.UNAUTHORIZED).bodyText().contains("1 essai.");
		assertThat(login(MARIE, "faux")).hasStatus(HttpStatus.TOO_MANY_REQUESTS).bodyText().contains("15 minutes");
		assertThat(login(MARIE, PASSWORD)).hasStatus(HttpStatus.TOO_MANY_REQUESTS);

		jdbc.update("UPDATE login_attempt SET last_at = last_at - interval '16 minutes'");
		assertThat(login(MARIE, PASSWORD)).hasStatusOk();
	}

	@Test
	void answersTheSameForAnAddressWithoutAccount() {
		String known = body(login(MARIE, "faux"));
		assertThat(body(login("inconnu@gpe.test", "faux"))).isEqualTo(known);
	}

	@Test
	void aRightPasswordForgetsTheWrongOnes() {
		login(MARIE, "faux");
		login(MARIE, "faux");
		assertThat(login(MARIE, PASSWORD)).hasStatusOk();
		assertThat(login(MARIE, "faux")).bodyText().contains("2 essais");
	}

	@Test
	void choosesANewPasswordFromTheLinkOnce() {
		MockHttpSession before = session(login(MARIE, PASSWORD));
		for (int i = 0; i < 3; i++) {
			login(MARIE, "faux");
		}
		assertThat(post("/api/auth/password/forgot", "{\"email\": \"" + MARIE + "\"}", null))
			.hasStatus(HttpStatus.NO_CONTENT);
		String token = mailed("/login/reset#([\\w-]+)");

		assertThat(reset(token, "court")).hasStatus(HttpStatus.BAD_REQUEST);
		assertThat(reset(token, NEW_PASSWORD)).hasStatus(HttpStatus.NO_CONTENT);
		assertThat(reset(token, "encore-un-autre-mot")).hasStatus(HttpStatus.CONFLICT);

		assertThat(mvc.get().uri("/api/auth/me").session(before)).hasStatus(HttpStatus.UNAUTHORIZED);
		// No longer locked either
		assertThat(login(MARIE, NEW_PASSWORD)).hasStatusOk();
	}

	@Test
	void refusesAnOldLink() {
		post("/api/auth/password/forgot", "{\"email\": \"" + MARIE + "\"}", null);
		String token = mailed("/login/reset#([\\w-]+)");
		jdbc.update("UPDATE account_code SET expires_at = now() - interval '1 minute'");

		assertThat(reset(token, NEW_PASSWORD)).hasStatus(HttpStatus.CONFLICT);
		assertThat(login(MARIE, PASSWORD)).hasStatusOk();
	}

	@Test
	void sendsNothingToAnUnknownAddressAndDoesNotSayIt() {
		assertThat(post("/api/auth/password/forgot", "{\"email\": \"inconnu@gpe.test\"}", null))
			.hasStatus(HttpStatus.NO_CONTENT);
		then(mailer).should(after(500).never()).send(any(), any(), any());
	}

	@Test
	void saysWhomToAskWhenNoMailCanLeave() {
		given(mailer.ready()).willReturn(false);
		assertThat(post("/api/auth/password/forgot", "{\"email\": \"" + MARIE + "\"}", null))
			.hasStatus(HttpStatus.CONFLICT)
			.bodyText()
			.contains("administrateur");
	}

	@Test
	void asksForTheCodeOnceTurnedOn() {
		turnOn();

		MvcTestResult login = login(MARIE, PASSWORD);
		assertThat(login).hasStatusOk().bodyJson().extractingPath("$.codeRequired").isEqualTo(true);
		MockHttpSession session = session(login);
		assertThat(mvc.get().uri("/api/auth/me").session(session)).hasStatus(HttpStatus.UNAUTHORIZED);
		String code = mailed("Votre code : (\\d{6})");
		// Only in the browser that gave the password
		assertThat(code(code, new MockHttpSession())).hasStatus(HttpStatus.CONFLICT);
		assertThat(code(wrong(code), session)).hasStatus(HttpStatus.CONFLICT).bodyText().contains("2 essais");
		assertThat(code(code, session)).hasStatusOk();
		assertThat(mvc.get().uri("/api/auth/me").session(session)).hasStatusOk();
		assertThat(code(code, session)).hasStatus(HttpStatus.CONFLICT);
	}

	@Test
	void refusesTheRightCodeAfterThreeWrongOnes() {
		turnOn();
		MockHttpSession session = session(login(MARIE, PASSWORD));
		String code = mailed("Votre code : (\\d{6})");
		for (int i = 0; i < 3; i++) {
			assertThat(code(wrong(code), session)).hasStatus(HttpStatus.CONFLICT);
		}
		assertThat(code(code, session)).hasStatus(HttpStatus.CONFLICT);
		assertThat(mvc.get().uri("/api/auth/me").session(session)).hasStatus(HttpStatus.UNAUTHORIZED);
	}

	@Test
	void turnsTheCodeOffWithThePassword() {
		MockHttpSession session = turnOn();
		assertThat(post("/api/auth/second-factor/stop", "{\"currentPassword\": \"faux\"}", session))
			.hasStatus(HttpStatus.CONFLICT);
		assertThat(post("/api/auth/second-factor/stop", "{\"currentPassword\": \"" + PASSWORD + "\"}", session))
			.hasStatus(HttpStatus.NO_CONTENT);
		assertThat(login(MARIE, PASSWORD)).bodyText().contains("Marie Durand");
	}

	@Test
	void keepsTheSecondFactorForSignedInUsers() {
		assertThat(post("/api/auth/second-factor/start", "{\"currentPassword\": \"" + PASSWORD + "\"}", null))
			.hasStatus(HttpStatus.UNAUTHORIZED);
		then(mailer).should(never()).send(any(), any(), any());
	}

	private MockHttpSession turnOn() {
		MockHttpSession session = session(login(MARIE, PASSWORD));
		assertThat(post("/api/auth/second-factor/start", "{\"currentPassword\": \"" + PASSWORD + "\"}", session))
			.hasStatus(HttpStatus.NO_CONTENT);
		assertThat(post("/api/auth/second-factor/confirm", "{\"code\": \"" + mailed("Votre code : (\\d{6})") + "\"}",
				session))
			.hasStatus(HttpStatus.NO_CONTENT);
		return session;
	}

	/** What the last mail sent to Marie contains. */
	private String mailed(String pattern) {
		ArgumentCaptor<String> text = ArgumentCaptor.forClass(String.class);
		then(mailer).should(timeout(5000).atLeastOnce()).send(eq(MARIE), any(), text.capture());
		Matcher found = Pattern.compile(pattern).matcher(text.getValue());
		assertThat(found.find()).isTrue();
		return found.group(1);
	}

	private static String wrong(String code) {
		return (code.charAt(0) == '9' ? "0" : "9") + code.substring(1);
	}

	private MvcTestResult code(String code, MockHttpSession session) {
		return post("/api/auth/login/code", "{\"code\": \"" + code + "\"}", session);
	}

	private MvcTestResult reset(String token, String password) {
		return post("/api/auth/password/reset",
				"{\"token\": \"" + token + "\", \"newPassword\": \"" + password + "\"}", null);
	}

	private MvcTestResult login(String email, String password) {
		return post("/api/auth/login", "{\"email\": \"" + email + "\", \"password\": \"" + password + "\"}", null);
	}

	private MvcTestResult post(String uri, String body, MockHttpSession session) {
		var request = mvc.post().uri(uri).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body);
		return (session == null ? request : request.session(session)).exchange();
	}

	private static MockHttpSession session(MvcTestResult result) {
		return (MockHttpSession) result.getMvcResult().getRequest().getSession(false);
	}

	private static String body(MvcTestResult result) {
		try {
			return result.getMvcResult().getResponse().getContentAsString();
		}
		catch (java.io.UnsupportedEncodingException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
