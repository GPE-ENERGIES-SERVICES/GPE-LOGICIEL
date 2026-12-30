package eu.gpefrance.tenders;

import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import eu.gpefrance.tenders.estimate.EstimateResponse;
import eu.gpefrance.tenders.user.AppUserPrincipal;

/**
 * An estimate leaves the server without its purchase prices nor its margins
 * for a user who does not see them, whatever the address asked.
 */
@RestControllerAdvice
class CostVisibility implements ResponseBodyAdvice<EstimateResponse> {

	@Override
	public boolean supports(MethodParameter method, Class<? extends HttpMessageConverter<?>> converter) {
		return EstimateResponse.class.equals(method.getParameterType());
	}

	@Override
	public EstimateResponse beforeBodyWrite(EstimateResponse estimate, MethodParameter method, MediaType type,
			Class<? extends HttpMessageConverter<?>> converter, ServerHttpRequest request, ServerHttpResponse response) {
		Authentication user = SecurityContextHolder.getContext().getAuthentication();
		boolean sees = user != null && user.getAuthorities()
			.stream()
			.anyMatch(granted -> AppUserPrincipal.COSTS.equals(granted.getAuthority()));
		return estimate == null || sees ? estimate : estimate.withoutCosts();
	}

}
