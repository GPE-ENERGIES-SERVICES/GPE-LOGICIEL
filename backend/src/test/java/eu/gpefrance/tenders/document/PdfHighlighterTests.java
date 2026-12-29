package eu.gpefrance.tenders.document;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotation;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class PdfHighlighterTests {

	private final PdfHighlighter highlighter = new PdfHighlighter();

	@TempDir
	private Path folder;

	@Test
	void marksTheQuoteOnItsPageOnly() throws IOException {
		Path pdf = pdf("Sommaire", "Article 4 : le délai est de 30 jours, ferme.", "Annexe");

		byte[] marked = highlighter.highlight(pdf, 2, "Le delai est  de 30 JOURS").orElseThrow();

		try (PDDocument document = Loader.loadPDF(marked)) {
			assertThat(document.getPage(0).getAnnotations()).isEmpty();
			assertThat(document.getPage(2).getAnnotations()).isEmpty();
			assertThat(document.getPage(1).getAnnotations()).singleElement().satisfies((PDAnnotation mark) -> {
				// The text starts at 72,700: the mark is after « Article 4 : », around the line.
				assertThat(mark.getRectangle().getLowerLeftX()).isBetween(115f, 135f);
				assertThat(mark.getRectangle().getLowerLeftY()).isBetween(690f, 700f);
				assertThat(mark.getRectangle().getUpperRightY()).isBetween(706f, 718f);
				assertThat(mark.getAppearance()).isNotNull();
			});
		}
	}

	@Test
	void marksEachPartOfAQuoteThatSkipsWordsEvenOnTheNextPage() throws IOException {
		Path pdf = pdf("Les modules sont garantis 15 ans", "et les onduleurs 5 ans");

		byte[] marked = highlighter.highlight(pdf, 1, "modules […] 15 ans et les onduleurs").orElseThrow();

		try (PDDocument document = Loader.loadPDF(marked)) {
			assertThat(document.getPage(0).getAnnotations()).isNotEmpty();
			assertThat(document.getPage(1).getAnnotations()).hasSize(1);
		}
	}

	@Test
	void marksNothingWhenTheQuoteIsNotOnThePage() throws IOException {
		Path pdf = pdf("Sommaire", "Le délai est de 30 jours");

		assertThat(highlighter.highlight(pdf, 1, "Le délai est de 30 jours")).isEmpty();
		assertThat(highlighter.highlight(pdf, 2, "Le délai est de 60 jours")).isEmpty();
		assertThat(highlighter.highlight(pdf, 9, "Le délai")).isEmpty();
		assertThat(highlighter.highlight(pdf, 1, " … ")).isEmpty();
	}

	private Path pdf(String... pages) throws IOException {
		return Files.write(folder.resolve("dce.pdf"), TestFiles.pdf(pages));
	}

}
