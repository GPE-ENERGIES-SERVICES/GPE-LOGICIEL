package eu.gpefrance.tenders.analysis;

import java.util.Arrays;

/**
 * Why an analysis did not succeed, stored with it. Only the failures that
 * may pass by themselves are tried again, and the label is what people read:
 * the reason in plain words, never a code; a missing configuration, a refused
 * key or a budget reached never are: retrying would change nothing.
 */
public enum FailureKind {

	/** No provider enabled, selected or ready (key missing). */
	NOT_CONFIGURED(false, "L'IA n'est pas activée sur le serveur"),

	/** The provider refused the key. */
	AUTHENTICATION(false, "La clé de l'IA n'est plus acceptée par le fournisseur : un administrateur doit la remplacer"),

	/** Too many requests: the provider asks to wait. */
	RATE_LIMITED(true, "Trop de demandes envoyées à l'IA en même temps"),

	/** Quota or credit exhausted at the provider. */
	QUOTA_EXCEEDED(false, "Il n'y a plus de crédit chez le fournisseur de l'IA : il faut en racheter"),

	/** Monthly ceiling of GPE reached (local estimate). */
	BUDGET_REACHED(false, "Le plafond de dépense du mois pour l'IA est atteint"),

	/** No answer in time. */
	TIMEOUT(true, "L'IA a mis trop de temps à répondre"),

	/** Server error or network failure of the provider. */
	TEMPORARY(true, "Le service d'IA est injoignable pour le moment"),

	/** The answer is not the expected JSON. */
	INVALID_RESPONSE(false, "La réponse de l'IA est incomplète ou illisible"),

	/** The documents cannot be used (empty, unreadable). */
	UNUSABLE_DOCUMENT(false, "Les documents sont vides ou illisibles"),

	/** The provider refused to process the content. */
	REFUSED(false, "L'IA a refusé de traiter ces documents"),

	/** The text does not fit in the context of the model. */
	CONTEXT_TOO_LARGE(false, "Les documents sont trop longs pour être lus en une fois"),

	/** Interrupted too many times (stops, lease expired). */
	INTERRUPTED(false, "Le travail a été interrompu à plusieurs reprises"),

	/** Unexpected error of the application. */
	UNEXPECTED(false, "Le logiciel a rencontré un problème interne pendant ce travail");

	private final boolean retryable;

	private final String label;

	FailureKind(boolean retryable, String label) {
		this.retryable = retryable;
		this.label = label;
	}

	public boolean retryable() {
		return retryable;
	}

	public String label() {
		return label;
	}

	/** The words of a stored kind; one the code no longer knows is said as unexpected. */
	public static String labelOf(String kind) {
		if (kind == null) {
			return null;
		}
		return Arrays.stream(values())
			.filter(value -> value.name().equals(kind))
			.findFirst()
			.orElse(UNEXPECTED)
			.label;
	}

}
