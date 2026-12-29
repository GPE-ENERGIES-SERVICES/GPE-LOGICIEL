package eu.gpefrance.tenders.document;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.color.PDColor;
import org.apache.pdfbox.pdmodel.graphics.color.PDDeviceRGB;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotationHighlight;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.springframework.stereotype.Component;

/**
 * Marks a quote in yellow in a copy of a PDF, so that what the AI read is seen
 * at once. The stored file never changes.
 */
@Component
public class PdfHighlighter {

	private static final PDColor YELLOW = new PDColor(new float[] { 1f, 0.87f, 0.2f }, PDDeviceRGB.INSTANCE);

	/**
	 * @param pageNumber the page cited; the quote may run on to the next one
	 * @return the marked copy, empty when the quote is not in the text of the
	 * page (scanned page, for example)
	 */
	public Optional<byte[]> highlight(Path pdf, int pageNumber, String quote) throws IOException {
		List<String> parts = QuoteText.parts(quote);
		if (parts.isEmpty()) {
			return Optional.empty();
		}
		try (PDDocument document = Loader.loadPDF(pdf.toFile())) {
			if (pageNumber < 1 || pageNumber > document.getNumberOfPages()) {
				return Optional.empty();
			}
			Letters letters = new Letters();
			letters.setStartPage(pageNumber);
			letters.setEndPage(pageNumber + 1);
			letters.getText(document);
			List<Letter> quoted = letters.find(parts);
			if (quoted.isEmpty()) {
				return Optional.empty();
			}
			mark(document, quoted);
			document.setAllSecurityToBeRemoved(true);
			ByteArrayOutputStream out = new ByteArrayOutputStream();
			document.save(out);
			return Optional.of(out.toByteArray());
		}
	}

	/** One mark per line of text. */
	private static void mark(PDDocument document, List<Letter> quoted) throws IOException {
		int start = 0;
		for (int i = 1; i <= quoted.size(); i++) {
			if (i == quoted.size() || !quoted.get(i).follows(quoted.get(i - 1))) {
				Letter first = quoted.get(start);
				PDPage page = document.getPage(first.page() - 1);
				PDAnnotationHighlight highlight = new PDAnnotationHighlight();
				float[] quad = quad(first.position(), quoted.get(i - 1).position(), page.getCropBox());
				highlight.setQuadPoints(quad);
				highlight.setRectangle(around(quad));
				highlight.setColor(YELLOW);
				highlight.setPrinted(true);
				highlight.setPage(page);
				highlight.constructAppearances(document);
				page.getAnnotations().add(highlight);
				start = i;
			}
		}
	}

	/** Top left, top right, bottom left, bottom right, along the direction of the text. */
	private static float[] quad(TextPosition first, TextPosition last, PDRectangle crop) {
		float x = first.getTextMatrix().getTranslateX() + crop.getLowerLeftX();
		float y = first.getTextMatrix().getTranslateY() + crop.getLowerLeftY();
		float endX = last.getEndX() + crop.getLowerLeftX();
		float endY = last.getEndY() + crop.getLowerLeftY();
		double angle = Math.atan2(first.getTextMatrix().getShearY(), first.getTextMatrix().getScaleX());
		float upX = (float) -Math.sin(angle) * first.getHeightDir();
		float upY = (float) Math.cos(angle) * first.getHeightDir();
		float above = 1.35f;
		float below = -0.35f;
		return new float[] { x + upX * above, y + upY * above, endX + upX * above, endY + upY * above,
				x + upX * below, y + upY * below, endX + upX * below, endY + upY * below };
	}

	private static PDRectangle around(float[] quad) {
		float left = Math.min(Math.min(quad[0], quad[2]), Math.min(quad[4], quad[6]));
		float right = Math.max(Math.max(quad[0], quad[2]), Math.max(quad[4], quad[6]));
		float bottom = Math.min(Math.min(quad[1], quad[3]), Math.min(quad[5], quad[7]));
		float top = Math.max(Math.max(quad[1], quad[3]), Math.max(quad[5], quad[7]));
		return new PDRectangle(left, bottom, right - left, top - bottom);
	}

	private record Letter(int page, TextPosition position) {

		/** On the same line, further along it. */
		boolean follows(Letter previous) {
			return page == previous.page && position.getDir() == previous.position.getDir()
					&& Math.abs(position.getYDirAdj() - previous.position.getYDirAdj()) < position.getHeightDir() / 2
					&& position.getXDirAdj() >= previous.position.getXDirAdj();
		}

	}

	/** The letters and digits of the pages read, each with its place. */
	private static final class Letters extends PDFTextStripper {

		private final StringBuilder text = new StringBuilder();

		private final List<Letter> places = new ArrayList<>();

		/** How many letters the first page has: a quote starts there. */
		private int firstPage;

		Letters() {
			// The order in which the quotes were read (PdfTextExtractor).
			setSortByPosition(true);
		}

		@Override
		protected void writeString(String line, List<TextPosition> positions) {
			for (TextPosition position : positions) {
				String compact = QuoteText.compact(position.getUnicode());
				text.append(compact);
				for (int i = 0; i < compact.length(); i++) {
					places.add(new Letter(getCurrentPageNo(), position));
				}
			}
			if (getCurrentPageNo() == getStartPage()) {
				firstPage = text.length();
			}
		}

		List<Letter> find(List<String> parts) {
			List<Letter> found = new ArrayList<>();
			int from = 0;
			for (String part : parts) {
				int index = text.indexOf(part, from);
				if (index < 0 || (from == 0 && index >= firstPage)) {
					return List.of();
				}
				from = index + part.length();
				found.addAll(places.subList(index, from));
			}
			return found;
		}

	}

}
