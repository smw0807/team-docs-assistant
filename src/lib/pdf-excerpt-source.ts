import { HttpError } from "./errors";
import type { SourceSection } from "./excerpts";
import { maxPdfBytes, maxPdfCharacters, maxPdfPages, pdfPageText } from "./pdf-page-text";

export { maxPdfBytes } from "./pdf-page-text";

/**
 * PDF의 텍스트 레이어를 페이지 순서대로 읽어 뷰어에서 확인할 쪽수를 붙인다.
 * @example const sections = await readPdfExcerptSource(await previewSample("demo-roadmap"));
 */
export const readPdfExcerptSource = async (bytes: Uint8Array): Promise<SourceSection[]> => {
  const sizeError = () => new HttpError(413, "PDF가 발췌할 수 있는 크기를 초과합니다.");
  if (bytes.length > maxPdfBytes) throw sizeError();
  const { getDocumentProxy } = await import("unpdf");
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes), {
      useSystemFonts: false, isEvalSupported: false, maxImageSize: 0, verbosity: 0,
    });
    try {
      if (pdf.numPages > maxPdfPages) throw sizeError();
      const sections: SourceSection[] = [];
      let characters = 0;
      for (let number = 1; number <= pdf.numPages; number += 1) {
        const page = await pdf.getPage(number);
        const content = await page.getTextContent();
        const size = content.items.reduce((sum, item) => sum + ("str" in item ? item.str.length + 1 : 0), 0);
        characters += size;
        if (characters > maxPdfCharacters) throw sizeError();
        const { text } = pdfPageText(content.items);
        if (text) sections.push({ text, location: `${number}쪽` });
        page.cleanup();
      }
      return sections;
    } finally {
      await pdf.destroy();
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(422, "PDF의 텍스트를 읽을 수 없습니다.");
  }
};
