package eu.gpefrance.tenders.collect.notice;

import java.util.List;

import javax.xml.stream.XMLStreamException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The notice of a tender in full: the one kept from the BOAMP, or the one TED publishes. */
@RestController
public class NoticeDetailsController {

	private static final Logger log = LoggerFactory.getLogger(NoticeDetailsController.class);

	/** One publication of the tender. */
	private record Publication(String source, String number, String payload) {
	}

	private final JdbcTemplate jdbc;

	private final JsonMapper json;

	private final RestClient ted;

	public NoticeDetailsController(JdbcTemplate jdbc, JsonMapper json, RestClient.Builder builder) {
		this.jdbc = jdbc;
		this.json = json;
		this.ted = builder.baseUrl("https://ted.europa.eu").build();
	}

	/** Empty when nothing more is published, as for a tender added by hand. */
	@GetMapping("/api/tenders/{id}/notice")
	public NoticeDetails notice(@PathVariable long id) {
		// The last complete notice first; the BOAMP is kept here, TED has to be asked.
		List<Publication> publications = jdbc.query("""
				SELECT n.source, n.external_id, CASE n.source WHEN 'BOAMP' THEN r.payload ->> 'donnees'
				    WHEN 'APPROCH' THEN r.payload ->> 'project' END AS notice
				FROM tender_notice n JOIN raw_notice r ON r.id = n.raw_notice_id
				WHERE n.tender_id = ? AND n.kind IN ('INITIAL', 'RECTIFICATION') AND n.source IN ('BOAMP', 'TED', 'APPROCH')
				ORDER BY array_position(ARRAY['BOAMP', 'TED', 'APPROCH'], n.source::text), n.published_at DESC NULLS LAST, n.id DESC""",
				(row, i) -> new Publication(row.getString("source"), row.getString("external_id"), row.getString("notice")),
				id);
		for (Publication publication : publications) {
			NoticeDetails details = read(publication);
			if (!details.isEmpty()) {
				return details;
			}
		}
		return NoticeDetails.NONE;
	}

	private NoticeDetails read(Publication publication) {
		try {
			if (!publication.source().equals("TED")) {
				if (publication.payload() == null) {
					return NoticeDetails.NONE;
				}
				JsonNode notice = json.readTree(publication.payload());
				return publication.source().equals("BOAMP") ? NoticeDetailsReader.read(notice)
						: NoticeDetailsReader.project(notice);
			}
			String xml = ted.get().uri("/en/notice/{number}/xml", publication.number()).retrieve().body(String.class);
			return xml == null ? NoticeDetails.NONE : NoticeDetailsReader.eforms(NoticeXml.read(xml));
		}
		catch (JacksonException | XMLStreamException | RestClientException ex) {
			// The rest of the page does not depend on it.
			log.warn("Notice {} {} not read in full: {}", publication.source(), publication.number(), ex.getMessage());
			return NoticeDetails.NONE;
		}
	}

}
