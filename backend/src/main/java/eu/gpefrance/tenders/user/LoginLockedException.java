package eu.gpefrance.tenders.user;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/** Too many wrong passwords for an address: none is checked for a while. */
public class LoginLockedException extends ErrorResponseException {

	public LoginLockedException(long minutes) {
		super(HttpStatus.TOO_MANY_REQUESTS,
				ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS,
						"Trop d'essais : la connexion est bloquée pour cette adresse. Réessayez dans " + minutes
								+ (minutes > 1 ? " minutes" : " minute") + ", ou utilisez « Mot de passe oublié ? »."),
				null);
	}

}
