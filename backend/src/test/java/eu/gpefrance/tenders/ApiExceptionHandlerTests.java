package eu.gpefrance.tenders;

import org.junit.jupiter.api.Test;

import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.json.JacksonJsonHttpMessageConverter;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/** What people read when something is refused: the reason, never a code nor an expression. */
class ApiExceptionHandlerTests {

	private final MockMvcTester mvc = MockMvcTester
		.of(java.util.List.of(new Form()), builder -> builder.setControllerAdvice(new ApiExceptionHandler()).build())
		.withHttpMessageConverters(java.util.List.of(new JacksonJsonHttpMessageConverter()));

	@Test
	void namesTheFieldAndHidesTheExpression() {
		assertThat(detail("{\"name\": \"GPE\", \"siren\": \"12\"}")).isEqualTo("« SIREN » n'est pas au bon format");
		assertThat(detail("{\"name\": \"\", \"siren\": \"123456789\"}")).startsWith("« Nom » ");
	}

	@Test
	void saysAnUnreadableRequestInFrench() {
		assertThat(detail("{")).startsWith("Une information saisie est mal écrite");
	}

	@Test
	void keepsTheReasonWrittenByTheApplication() {
		assertThat(detail("{\"name\": \"refused\", \"siren\": \"123456789\"}")).isEqualTo("Ce nom est déjà pris.");
	}

	private String detail(String body) {
		var result = mvc.post().uri("/form").contentType(MediaType.APPLICATION_JSON).content(body).exchange();
		return assertThat(result).bodyJson().convertTo(ProblemDetail.class).actual().getDetail();
	}

	record Body(@NotBlank String name, @Pattern(regexp = "\\d{9}") String siren) {
	}

	@RestController
	static class Form {

		@PostMapping("/form")
		void save(@Valid @RequestBody Body body) {
			if ("refused".equals(body.name())) {
				throw new ResponseStatusException(org.springframework.http.HttpStatus.CONFLICT, "Ce nom est déjà pris.");
			}
		}

	}

}
