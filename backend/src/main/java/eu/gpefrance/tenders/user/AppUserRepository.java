package eu.gpefrance.tenders.user;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

	Optional<AppUser> findByEmail(String email);

	boolean existsByEmail(String email);

	boolean existsByDisplayNameIgnoreCase(String displayName);

	boolean existsByDisplayNameIgnoreCaseAndIdNot(String displayName, Long id);

	List<AppUser> findAllByOrderByDisplayName();

	long countByRoleAndEnabledTrue(Role role);

	boolean existsByIdAndEnabledTrueAndSessionVersion(Long id, int sessionVersion);

	/** Only this column: signing in never writes back an account being changed elsewhere. */
	@Modifying
	@Query("update AppUser u set u.lastLoginAt = :at where u.id = :id")
	void recordLogin(Long id, Instant at);

}
