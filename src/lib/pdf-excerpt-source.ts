import { HttpError } from "./errors";
import type { SourceSection } from "./excerpts";

export const maxPdfBytes = 8 * 1024 * 1024;
const maxPdfPages = 100;
const maxPdfCharacters = 1_000_000;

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
        const parts: string[] = [];
        for (const item of content.items) {
          if (!("str" in item)) continue;
          characters += item.str.length + 1;
          if (characters > maxPdfCharacters) throw sizeError();
          parts.push(item.str, item.hasEOL ? "\n" : "");
        }
        // 일부 PDF는 공백 글리프를 제어 문자로 인코딩한다. 본래의 탭과 줄바꿈은 보존한다.
        const text = parts.join("").replace(/[^\P{Cc}\t\r\n]/gu, " ").trim();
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
