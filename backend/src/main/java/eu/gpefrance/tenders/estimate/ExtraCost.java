package eu.gpefrance.tenders.estimate;

import java.math.BigDecimal;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/**
 * A cost of the whole estimate, typed by the estimator: a site cost (nacelle,
 * travel...) spread over the unit prices, or a fixed charge of this job, which
 * only lowers the net margin.
 */
@Embeddable
public class ExtraCost {

	public enum Kind {

		/** Frais chantier: added to the prices. */
		SITE,

		/** Charge fixe: taken from the margin. */
		FIXED

	}

	public enum Mode {

		/** An amount in euros excluding tax. */
		AMOUNT,

		/** A rate of the total excluding tax (0.05 for 5 %). */
		PERCENT

	}

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private Kind kind;

	private String code;

	@Column(nullable = false)
	private String label;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private Mode mode;

	@Column(nullable = false)
	private BigDecimal amount;

	protected ExtraCost() {
	}

	ExtraCost(Kind kind, String code, String label, Mode mode, BigDecimal amount) {
		this.kind = kind;
		this.code = code;
		this.label = label;
		this.mode = mode;
		this.amount = amount;
	}

	/** Its value in euros on a total excluding tax. */
	BigDecimal on(BigDecimal total) {
		return mode == Mode.AMOUNT ? amount : total.multiply(amount);
	}

	public Kind getKind() {
		return kind;
	}

	public String getCode() {
		return code;
	}

	public String getLabel() {
		return label;
	}

	public Mode getMode() {
		return mode;
	}

	public BigDecimal getAmount() {
		return amount;
	}

}
