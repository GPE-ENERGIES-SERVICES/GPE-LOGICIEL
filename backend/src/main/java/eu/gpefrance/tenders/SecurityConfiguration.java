package eu.gpefrance.tenders;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;

/**
 * Session-based security for the web interface. The CSRF token is sent in the
 * XSRF-TOKEN cookie and must come back in the X-XSRF-TOKEN header.
 */
@Configuration(proxyBeanMethods = false)
public class SecurityConfiguration {

	@Bean
	SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
		http.authorizeHttpRequests(requests -> requests
			.requestMatchers("/actuator/health/**", "/actuator/health").permitAll()
			.requestMatchers(HttpMethod.POST, "/api/auth/login").permitAll()
			.requestMatchers(HttpMethod.GET, "/api/auth/csrf").permitAll()
			.requestMatchers(HttpMethod.POST, "/api/collect-runs").hasRole("ADMIN")
			.requestMatchers(HttpMethod.PUT, "/api/filter-criteria").hasRole("ADMIN")
			.requestMatchers("/api/users/**").hasRole("ADMIN")
			.requestMatchers(HttpMethod.GET, "/api/pricing-settings", "/api/pricing-rates", "/api/suppliers")
				.authenticated()
			.requestMatchers("/api/pricing-settings", "/api/pricing-rates/**", "/api/suppliers/**").hasRole("ADMIN")
			// The price library: read by every user, filled by an administrator.
			.requestMatchers(HttpMethod.GET, "/api/price-library", "/api/price-library/**").authenticated()
			.requestMatchers("/api/price-library/**").hasRole("ADMIN")
			// The technical sheets: read by every user, filled by an administrator.
			.requestMatchers(HttpMethod.GET, "/api/equipment-sheets", "/api/equipment-sheets/**").authenticated()
			.requestMatchers("/api/equipment-sheets", "/api/equipment-sheets/**").hasRole("ADMIN")
			.requestMatchers(HttpMethod.PUT, "/api/guide-notes/EQUIPMENT").hasRole("ADMIN")
			// The company: read by every user (estimates, bids), changed by an administrator.
			.requestMatchers(HttpMethod.GET, "/api/company/**").authenticated()
			.requestMatchers("/api/company/**").hasRole("ADMIN")
			.requestMatchers("/api/duplicates", "/api/duplicates/**").hasRole("ADMIN")
			.requestMatchers("/api/ai-usage", "/api/ai-usage/**").hasRole("ADMIN")
			.requestMatchers("/api/dce/**").hasRole("ADMIN")
			.requestMatchers(HttpMethod.POST, "/api/dce-links/*/retry").hasRole("ADMIN")
			.requestMatchers(HttpMethod.GET, "/api/analyses", "/api/analyses/quality", "/api/analyses/configuration")
				.hasRole("ADMIN")
			.anyRequest().authenticated())
			.csrf(csrf -> csrf.spa())
			.exceptionHandling(exceptions -> exceptions
				.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
			.logout(logout -> logout.logoutUrl("/api/auth/logout")
				.logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
			.formLogin(form -> form.disable())
			.httpBasic(basic -> basic.disable());
		return http.build();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	AuthenticationManager authenticationManager(UserDetailsService userDetailsService,
			PasswordEncoder passwordEncoder) {
		DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
		provider.setPasswordEncoder(passwordEncoder);
		return new ProviderManager(provider);
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

}
