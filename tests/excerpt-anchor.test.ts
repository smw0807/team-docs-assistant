import { describe, expect, it } from "vitest";
import { excerptHref, matchesExcerptAnchor, parseExcerptHash } from "@/lib/excerpt-anchor";
import { selectExcerpts } from "@/lib/excerpts";

describe("발췌 위치 링크", () => {
  it("다른 구역과 같은 구역 안에 같은 문장이 있어도 점수가 높은 실제 위치를 가리킨다", () => {
    const quote = "자료를 확인합니다.";
    const text = `📝\r\n# 안내\r\n\t${quote}\r\n\r\n## 자료 일정\r\n  ${quote}  \r\n`;
    const [hit] = selectExcerpts(["자료", "일정"], [{ text: quote }, { text }], "일정.md");
    expect(hit.text).toBe(quote);
    const start = text.lastIndexOf(quote);
    expect(hit.anchor).toMatchObject({ section: 1, start, end: start + quote.length });
    expect(matchesExcerptAnchor(text, hit.anchor)).toBe(true);
    expect(matchesExcerptAnchor(text.replaceAll(quote, "문서를 확인합니다."), hit.anchor)).toBe(false);
    expect(matchesExcerptAnchor(text.slice(0, start), hit.anchor)).toBe(false);
    const url = new URL(excerptHref("공유 파일", hit.anchor), "https://example.test");
    expect(parseExcerptHash(url.hash)).toEqual(hit.anchor);
    expect(decodeURIComponent(url.pathname)).toBe("/documents/공유 파일");
    expect(decodeURIComponent(url.href)).not.toContain(quote);
  });

  it("긴 줄 뒤의 구절도 선행 공백과 이모지를 포함한 원본 좌표로 찾는다", () => {
    const text = "첫 줄\r\n   " + "표를 확인하세요. 📝 ".repeat(90) + "\t수료하려면 보고서를 제출합니다.";
    const [hit] = selectExcerpts(["수료"], [{ text }], "교육");
    expect(hit.anchor.start).toBeGreaterThan(360);
    expect(text.slice(hit.anchor.start, hit.anchor.end)).toBe(hit.text);
    expect(matchesExcerptAnchor(text, hit.anchor)).toBe(true);
  });

  it("소제목과 설명 사이의 CRLF 및 셀 내부 줄바꿈을 원문 범위에 포함한다", () => {
    const document = "앞부분\r\n  준비 조건\r\n\r\n준비는 3일 걸립니다.\r\n다음 줄";
    const [paragraph] = selectExcerpts(["준비", "조건"], [{ text: document }], "준비 안내");
    expect(document.slice(paragraph.anchor.start, paragraph.anchor.end)).toBe("준비 조건\r\n\r\n준비는 3일 걸립니다.");
    const sheet = "\t도구\t장비를 미리\n준비해야 합니다.\t";
    const [row] = selectExcerpts(["준비"], [{ text: sheet, isTableRow: true }], "준비 점검");
    expect(sheet.slice(row.anchor.start, row.anchor.end)).toBe(sheet.trim());
    expect(row.anchor.start).toBe(1);
  });

  it.each(["", "#제목", "#excerpt=1.2.2.aabbccdd", "#excerpt=1.-2.4.aabbccdd",
    "#excerpt=1.2.4.wrong", "#excerpt=9007199254740992.0.4.aabbccdd", "#excerpt=1.2.3.aabbccdd&other=1",
  ])("잘못된 위치나 다른 용도의 프래그먼트는 무시한다 (%s)", hash => {
    expect(parseExcerptHash(hash)).toBeNull();
  });
});
