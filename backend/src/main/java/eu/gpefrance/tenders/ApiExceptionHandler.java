package eu.gpefrance.tenders;

import java.util.Arrays;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.context.MessageSourceResolvable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Errors are returned as RFC 9457 problem details. Validation errors list
 * each invalid field so the interface can show them. The refusals of the
 * framework, in English, are said in plain French: never a code.
 */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Map<String, String> FIELDS = Map.ofEntries(Map.entry("name", "Nom"),
			Map.entry("displayName", "Prénom et nom"), Map.entry("firstName", "Prénom"),
			Map.entry("lastName", "Nom"), Map.entry("email", "Adresse e-mail"), Map.entry("phone", "Téléphone"),
			Map.entry("password", "Mot de passe"), Map.entry("currentPassword", "Mot de passe actuel"),
			Map.entry("newPassword", "Nouveau mot de passe"), Map.entry("code", "Code"), Map.entry("label", "Désignation"),
			Map.entry("title", "Titre"), Map.entry("quantity", "Quantité"), Map.entry("unit", "Unité"),
			Map.entry("amount", "Montant"), Map.entry("minAmount", "Montant minimum"),
			Map.entry("maxAmount", "Montant maximum"), Map.entry("monthlyBudget", "Plafond"),
			Map.entry("siren", "SIREN"), Map.entry("siret", "SIRET"), Map.entry("apeCode", "Code APE"),
			Map.entry("postalCode", "Code postal"), Map.entry("departments", "Départements"),
			Map.entry("cpvPrefixes", "Codes CPV"), Map.entry("keywords", "Mots-clés"),
			Map.entry("notes", "Notes"), Map.entry("description", "Description"));

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		String detail = ex.getBindingResult()
			.getAllErrors()
			.stream()
			.map(ApiExceptionHandler::reason)
			.distinct()
			.collect(Collectors.joining(" ; "));
		return super.handleExceptionInternal(ex, ProblemDetail.forStatusAndDetail(status, detail), headers, status,
				request);
	}

	@Override
	protected ResponseEntity<Object> handleHandlerMethodValidationException(HandlerMethodValidationException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		String detail = ex.getAllErrors()
			.stream()
			.map(ApiExceptionHandler::reason)
			.distinct()
			.collect(Collectors.joining(" ; "));
		return super.handleExceptionInternal(ex, ProblemDetail.forStatusAndDetail(status, detail), headers, status,
				request);
	}

	/** The other refusals of the framework; our own exceptions already carry their reason. */
	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode status, WebRequest request) {
		if (ex instanceof ErrorResponseException own && own.getBody().getDetail() != null) {
			return super.handleExceptionInternal(ex, body, headers, status, request);
		}
		String detail = switch (status.value()) {
			case 400 -> "Une information saisie est mal écrite ou manque : vérifiez le formulaire.";
			case 404 -> "Cette page ou cette fonction n'existe pas dans la version du logiciel en service.";
			case 413 -> "Le fichier est trop volumineux pour être envoyé.";
			case 405, 406, 415 -> "Le logiciel a envoyé une demande que le serveur ne comprend pas : rechargez la page.";
			default -> "Le logiciel a rencontré un problème interne. Réessayez, et prévenez un administrateur si ça "
					+ "continue.";
		};
		return super.handleExceptionInternal(ex, ProblemDetail.forStatusAndDetail(status, detail), headers, status,
				request);
	}

	/** The rules written for a field start with a capital; the others only say « ne doit pas être vide ». */
	private static String reason(MessageSourceResolvable error) {
		String message = String.valueOf(error.getDefaultMessage());
		if (Character.isUpperCase(message.charAt(0))) {
			return message;
		}
		String field = error instanceof FieldError wrong ? wrong.getField().replaceAll(".*\\.|\\[.*", "") : "";
		String name = FIELDS.containsKey(field) ? "« " + FIELDS.get(field) + " »" : "Un des champs";
		String[] codes = error.getCodes();
		// Its own message shows the expression.
		boolean pattern = codes != null && Arrays.asList(codes).contains("Pattern");
		return name + " " + (pattern ? "n'est pas au bon format" : message);
	}

}
