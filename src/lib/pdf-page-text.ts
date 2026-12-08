type PdfTextItem = { str: string; hasEOL: boolean };
type PdfContentItem = PdfTextItem | { type: string };

export const maxPdfBytes = 8 * 1024 * 1024;
export const maxPdfPages = 100;
export const maxPdfCharacters = 1_000_000;

/**
 * PDF에서 공백으로 사용한 제어 글리프를 UTF-16 길이가 같은 공백으로 바꾼다.
 * @example const text = normalizePdfSpaces("제품\u0001로드맵"); // 제품 로드맵
 */
export const normalizePdfSpaces = (text: string): string => text.replace(/[^\P{Cc}\t\r\n]/gu, " ");

/**
 * 검색과 Viewer가 PDF 글자 조각과 줄바꿈을 동일한 UTF-16 위치로 읽게 한다.
 * @example const pageText = pdfPageText(content.items);
 */
export const pdfPageText = (items: PdfContentItem[]) => {
  const runs = items.filter((item): item is PdfTextItem => "str" in item);
  const raw = normalizePdfSpaces(runs.map(item => item.str + (item.hasEOL ? "\n" : "")).join(""));
  const leadingSpace = raw.length - raw.trimStart().length;
  return { text: raw.trim(), leadingSpace, runs };
};

/**
 * PDF 원문의 선택 범위를 실제 텍스트 레이어 각 조각의 시작·끝 위치로 바꾼다.
 * @example const spans = pdfSelectionSpans(pageText, anchor.start, anchor.end);
 */
export const pdfSelectionSpans = (page: ReturnType<typeof pdfPageText>, start: number, end: number) => {
  const spans: { index: number; start: number; end: number }[] = [];
  let cursor = -page.leadingSpace;
  for (const [index, run] of page.runs.entries()) {
    const from = Math.max(0, start - cursor);
    const to = Math.min(run.str.length, end - cursor);
    if (from < to) spans.push({ index, start: from, end: to });
    cursor += run.str.length + Number(run.hasEOL);
    if (cursor >= end) break;
  }
  return spans;
};
