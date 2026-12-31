package eu.gpefrance.tenders.collect.notice;

import java.io.StringReader;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.JsonNodeFactory;
import tools.jackson.databind.node.ObjectNode;

/** An eForms notice in XML (TED), in the JSON form the BOAMP gives of the same notices. */
final class NoticeXml {

	private NoticeXml() {
	}

	static JsonNode read(String xml) throws XMLStreamException {
		XMLInputFactory factory = XMLInputFactory.newFactory();
		factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
		factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
		XMLStreamReader reader = factory.createXMLStreamReader(new StringReader(xml));
		try {
			while (reader.next() != XMLStreamConstants.START_ELEMENT) {
				// up to the root
			}
			return element(reader);
		}
		finally {
			reader.close();
		}
	}

	private static JsonNode element(XMLStreamReader reader) throws XMLStreamException {
		ObjectNode node = JsonNodeFactory.instance.objectNode();
		for (int i = 0; i < reader.getAttributeCount(); i++) {
			node.put("@" + reader.getAttributeLocalName(i), reader.getAttributeValue(i));
		}
		StringBuilder text = new StringBuilder();
		for (int event = reader.next(); event != XMLStreamConstants.END_ELEMENT; event = reader.next()) {
			if (event == XMLStreamConstants.START_ELEMENT) {
				String prefix = reader.getPrefix();
				String name = prefix == null || prefix.isEmpty() ? reader.getLocalName()
						: prefix + ":" + reader.getLocalName();
				JsonNode child = element(reader);
				JsonNode same = node.get(name);
				if (same instanceof ArrayNode several) {
					several.add(child);
				}
				else if (same != null) {
					node.putArray(name).add(same).add(child);
				}
				else {
					node.set(name, child);
				}
			}
			else if (event == XMLStreamConstants.CHARACTERS || event == XMLStreamConstants.CDATA) {
				text.append(reader.getText());
			}
		}
		if (!text.toString().isBlank()) {
			node.put("#text", text.toString().strip());
		}
		return node;
	}

}
