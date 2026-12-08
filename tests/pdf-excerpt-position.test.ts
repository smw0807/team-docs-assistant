import { expect, it } from "vitest";
import { pdfPageText, pdfSelectionSpans } from "@/lib/pdf-page-text";

it("쪽 앞의 공백과 줄바꿈을 건너뛰어 여러 PDF 글자 조각 안의 같은 범위를 표시한다", () => {
  const page = pdfPageText([
    { str: " ", hasEOL: true }, { type: "beginMarkedContent" },
    { str: "🍎 사과", hasEOL: false }, { str: "\x01", hasEOL: false },
    { str: "모듈", hasEOL: true }, { str: "이수 완료", hasEOL: true },
    { type: "endMarkedContent" },
  ]);
  expect(page.text).toBe("🍎 사과 모듈\n이수 완료");
  const start = page.text.indexOf("과");
  const end = page.text.indexOf(" 완료");
  expect(pdfSelectionSpans(page, start, end)).toEqual([
    { index: 1, start: 4, end: 5 }, { index: 2, start: 0, end: 1 },
    { index: 3, start: 0, end: 2 }, { index: 4, start: 0, end: 2 },
  ]);
});

it("한 쪽에 같은 단어가 반복되어도 발췌한 두 번째 단어 범위만 고른다", () => {
  const page = pdfPageText([{ str: "이수 이수", hasEOL: true }, { str: "", hasEOL: true }]);
  expect(pdfSelectionSpans(page, 3, 5)).toEqual([{ index: 0, start: 3, end: 5 }]);
});
