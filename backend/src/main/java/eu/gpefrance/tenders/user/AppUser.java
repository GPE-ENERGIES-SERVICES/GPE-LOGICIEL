package eu.gpefrance.tenders.user;

import java.time.Instant;
import java.util.Locale;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "app_user")
public class AppUser {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(nullable = false, updatable = false)
	private String email;

	@Column(name = "display_name", nullable = false)
	private String displayName;

	/** The name before the last renaming: sessions and work already queued still carry it. */
	@Column(name = "former_name")
	private String formerName;

	@Column(name = "password_hash", nullable = false)
	private String passwordHash;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private Role role;

	@Column(nullable = false)
	private boolean enabled = true;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	/** Raised to end the sessions already open. */
	@Column(name = "session_version", nullable = false)
	private int sessionVersion;

	/** When its owner chose the password, null while it is the one given by an administrator. */
	@Column(name = "password_changed_at")
	private Instant passwordChangedAt;

	@Column(name = "last_login_at")
	private Instant lastLoginAt;

	/** A code by mail is asked after the password. */
	@Column(name = "second_factor", nullable = false)
	private boolean secondFactor;

	/** Sees the purchase prices and the margins; an administrator always does. */
	@Column(name = "sees_costs", nullable = false)
	private boolean seesCosts = true;

	protected AppUser() {
	}

	public AppUser(String email, String displayName, String passwordHash, Role role, Instant now) {
		this.email = normalizeEmail(email);
		this.displayName = displayName.strip();
		this.passwordHash = passwordHash;
		this.role = role;
		this.createdAt = now;
	}

	public static String normalizeEmail(String email) {
		return email.strip().toLowerCase(Locale.ROOT);
	}

	public void update(String displayName, Role role, boolean enabled, boolean seesCosts) {
		if (!this.displayName.equals(displayName.strip())) {
			this.formerName = this.displayName;
		}
		if (this.role != role || this.enabled != enabled || this.seesCosts != seesCosts) {
			endSessions();
		}
		this.displayName = displayName.strip();
		this.role = role;
		this.enabled = enabled;
		this.seesCosts = seesCosts;
	}

	public boolean seesCosts() {
		return role == Role.ADMIN || seesCosts;
	}

	/** @param at when its owner chose it, null when an administrator gives it */
	public void changePassword(String passwordHash, Instant at) {
		this.passwordHash = passwordHash;
		this.passwordChangedAt = at;
		endSessions();
	}

	public void setSecondFactor(boolean secondFactor) {
		this.secondFactor = secondFactor;
	}

	public boolean isSecondFactor() {
		return secondFactor;
	}

	public void endSessions() {
		sessionVersion++;
	}

	public int getSessionVersion() {
		return sessionVersion;
	}

	public Instant getPasswordChangedAt() {
		return passwordChangedAt;
	}

	public Instant getLastLoginAt() {
		return lastLoginAt;
	}

	public Long getId() {
		return id;
	}

	public String getEmail() {
		return email;
	}

	public String getDisplayName() {
		return displayName;
	}

	public String getPasswordHash() {
		return passwordHash;
	}

	public Role getRole() {
		return role;
	}

	public boolean isEnabled() {
		return enabled;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

}
