package eu.gpefrance.tenders.user;

import java.time.Instant;

/**
 * @param passwordChangedAt null while the password is the one given by an administrator
 * @param secondFactor a code by mail is asked after the password
 * @param seesCosts sees the purchase prices and the margins
 */
public record UserResponse(Long id, String email, String displayName, Role role, boolean enabled,
		Instant createdAt, Instant lastLoginAt, Instant passwordChangedAt, boolean secondFactor, boolean seesCosts) {

	static UserResponse from(AppUser user) {
		return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole(),
				user.isEnabled(), user.getCreatedAt(), user.getLastLoginAt(), user.getPasswordChangedAt(),
				user.isSecondFactor(), user.seesCosts());
	}

}
