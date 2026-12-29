package eu.gpefrance.tenders.user;

import java.io.IOException;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

/**
 * Ends the sessions opened before the account was disabled or its password or
 * role changed: the session keeps what the user was when signing in, so it is
 * compared with the account at each request.
 */
public class SessionCheckFilter extends OncePerRequestFilter {

	private static final String ACCOUNT = "gpe.account";

	private static final String VERSION = "gpe.sessionVersion";

	private final AppUserDetailsService users;

	public SessionCheckFilter(AppUserDetailsService users) {
		this.users = users;
	}

	/** Ties the session to the account as it is now. */
	static void bind(HttpSession session, Long account, int version) {
		session.setAttribute(ACCOUNT, account);
		session.setAttribute(VERSION, version);
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		HttpSession session = request.getSession(false);
		if (session != null && session.getAttribute(ACCOUNT) instanceof Long account
				&& !users.isSessionValid(account, (Integer) session.getAttribute(VERSION))) {
			session.invalidate();
			SecurityContextHolder.clearContext();
		}
		chain.doFilter(request, response);
	}

}
