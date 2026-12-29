package eu.gpefrance.tenders.user;

import java.time.Instant;

/** @param passwordChangedAt null while the password is the one given by an administrator */
public record UserResponse(Long id, String email, String displayName, Role role, boolean enabled,
		Instant createdAt, Instant lastLoginAt, Instant passwordChangedAt) {

	static UserResponse from(AppUser user) {
		return new UserResponse(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole(),
				user.isEnabled(), user.getCreatedAt(), user.getLastLoginAt(), user.getPasswordChangedAt());
	}

}
