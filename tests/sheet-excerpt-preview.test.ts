import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SheetExcerptPreview } from "@/components/document/sheet-excerpt-preview";
import { findSheetExcerpt } from "@/components/document/sheet-excerpt-range";
import { excerptDigest } from "@/lib/excerpt-anchor";
import type { TextPreview } from "@/lib/text-preview";

it("머리글과 빈 행이 있는 표에서 UTF-16 구간을 각 셀의 원문으로 되돌린다", () => {
  const rows = [["이름", "설명"], [], ["강의🍎", "두 줄\n내용", "통과"]];
  const sheet: Extract<TextPreview, { kind: "sheet" }> = { kind: "sheet", rows, sectionRows: [2], headerIndex: 0 };
  const text = rows[2].join("\t");
  const start = text.indexOf("🍎");
  const end = text.indexOf("내용") + "내용".length;
  const anchor = { section: 0, start, end, digest: excerptDigest(text.slice(start, end)) };
  expect(findSheetExcerpt(sheet, anchor)).toEqual({
    rowIndex: 2, ranges: [{ start: 2, end: 4 }, { start: 0, end: 6 }, null],
  });
  const html = renderToStaticMarkup(createElement(SheetExcerptPreview, { sheet, anchor }));
  expect(html).toContain("aria-label=\"3행\"");
  expect(html.match(/<mark[^>]*>(.*?)<\/mark>/gs)?.map(mark => mark.replace(/<[^>]*>/g, ""))).toEqual(["🍎", "두 줄\n내용"]);
  expect(html).toContain("통과");
});

it("긴 시트는 발췌가 있는 페이지에서 시작하고 현재 내용이 달라졌으면 강조하지 않는다", () => {
  const rows = Array.from({ length: 115 }, (_, i) => [`교육 자료 ${i + 1}`]);
  const sheet: Extract<TextPreview, { kind: "sheet" }> = { kind: "sheet", rows, sectionRows: rows.map((_, i) => i), headerIndex: -1 };
  const text = rows[95][0];
  const anchor = { section: 95, start: 0, end: text.length, digest: excerptDigest(text) };
  const html = renderToStaticMarkup(createElement(SheetExcerptPreview, { sheet, anchor }));
  expect(html).toContain("81–115행");
  expect(html).toMatch(/<mark[^>]*>교육 자료 96<\/mark>/);
  const stale = renderToStaticMarkup(createElement(SheetExcerptPreview, { sheet, anchor: { ...anchor, section: 90 } }));
  expect(stale).toContain("현재 문서에서 발췌 위치를 찾을 수 없습니다.");
  expect(stale).not.toContain("<mark");
});
