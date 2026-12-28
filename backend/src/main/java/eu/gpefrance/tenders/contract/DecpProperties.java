package eu.gpefrance.tenders.contract;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * @param enabled collected every day, or at the next start when it was missed
 * @param baseUrl URL of the dataset of the contracts (arrêté du 22/12/2022) on
 * the open data portal of the ministry of economy, open without account
 * @param months how far back the contracts are read, by notification date
 */
@ConfigurationProperties("decp")
public record DecpProperties(@DefaultValue("true") boolean enabled, String baseUrl, @DefaultValue("12") int months) {
}
