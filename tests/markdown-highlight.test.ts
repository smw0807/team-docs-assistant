import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import MarkdownBody from "@/components/document/markdown/markdown-body";
import { excerptDigest } from "@/lib/excerpt-anchor";
import type { ExcerptAnchor } from "@/lib/types";

/** 동일한 문구가 반복된 경우에도 마지막 위치를 지정한 뷰어 링크로 렌더링한다. */
const renderExcerpt = (text: string, selection: string, override?: Partial<ExcerptAnchor>) => {
  const start = text.lastIndexOf(selection);
  const anchor = { section: 0, start, end: start + selection.length, digest: excerptDigest(selection), ...override };
  return renderToStaticMarkup(createElement(MarkdownBody, { text, anchor }));
};

it("이모지와 CRLF 뒤에 있는 두 번째 구절만 강조하고 링크와 강조 서식을 그대로 둔다", () => {
  const text = "🍎 **같은 단어**\r\n\r\n🍊 **같은 단어**와 [링크](https://example.com)";
  const html = renderExcerpt(text, "같은 단어");
  expect(html).toContain("<strong>같은 단어</strong>");
  expect(html).toMatch(/🍊 <strong><mark[^>]*>같은 단어<\/mark><\/strong>/);
  expect(html).toContain('href="https://example.com"');
  expect(html.match(/class="excerpt-highlight"/g)).toHaveLength(1);
});

it("표 행 전체를 선택하면 해당 행 하나만 강조한다", () => {
  const row = "| 문구 검토 | 제품팀 |";
  const text = ["| 항목 | 담당 |", "| --- | --- |", row, "| 배포 | 개발팀 |", row].join("\r\n");
  const html = renderExcerpt(text, row);
  expect(html).toMatch(/<tr class="excerpt-highlight" tabindex="-1"><td>문구 검토<\/td><td>제품팀<\/td><\/tr>\s*<\/tbody>/i);
  expect(html.match(/class="excerpt-highlight"/g)).toHaveLength(1);
});

it("긴 문단 안에서 문장과 코드 블록 안에서 지정한 줄만 강조한다", () => {
  const paragraph = "앞 문구 &amp; 원문.\n글이 길어도 여기만 읽습니다. 다음 문장.";
  expect(renderExcerpt(paragraph, "여기만 읽습니다.")).toMatch(/글이 길어도 <mark[^>]*>여기만 읽습니다\.<\/mark> 다음 문장/);
  const code = ["```ts", "const same = 1;", "const other = 2;", "const same = 1;", "```"].join("\n");
  expect(renderExcerpt(code, "const same = 1;")).toMatch(/const same = 1;\nconst other = 2;\n<mark[^>]*>const same = 1;<\/mark>/);
});

it("줄바꿈을 걸치는 발췌는 양쪽 문단 모두에서 강조한다", () => {
  const html = renderExcerpt("처음 줄.\n\n대상 1\n\n대상 2. 마지막.", "대상 1\n\n대상 2.");
  expect(html).toMatch(/<mark[^>]*>대상 1<\/mark>/);
  expect(html).toMatch(/<mark[^>]*>대상 2\.<\/mark> 마지막\./);
});

it("선택 양쪽의 문자 참조와 이스케이프를 표시 길이로 환산해 두 번째 구절만 표시한다", () => {
  const text = String.raw`첫 &amp; 앞. 원하는 구간. \*중간\*. 원하는 구간. 뒤 &lt; 끝.`;
  expect(renderExcerpt(text, "원하는 구간.")).toMatch(
    /첫 &amp; 앞\. 원하는 구간\. \*중간\*\. <mark[^>]*>원하는 구간\.<\/mark> 뒤 &lt; 끝\./,
  );
  const escaped = String.raw`\*앞\* &#x1f34e; &copy; \_선택\_ &mdash; 뒤 &lt; 끝.`;
  expect(renderExcerpt(escaped, String.raw`&copy; \_선택\_`)).toMatch(
    /\*앞\* 🍎 <mark[^>]*>© _선택_<\/mark> — 뒤 &lt; 끝\./,
  );
  expect(renderExcerpt(escaped, "copy")).toMatch(/🍎 <mark[^>]*>©<\/mark> _선택_/);
});

it("원문 변경이나 렌더링하지 않는 HTML은 표시할 위치를 안내하며 임의의 내용을 강조하지 않는다", () => {
  const stale = renderExcerpt("수정된 원문", "원문", { digest: excerptDigest("이전") });
  expect(stale).toContain('role="status"');
  expect(stale).not.toContain("excerpt-highlight");
  const hidden = renderExcerpt("# 안내\n\n<script>secret()</script>", "secret()");
  expect(hidden).toContain('role="status"');
  expect(hidden).not.toContain("secret()");
  expect(hidden).not.toContain("excerpt-highlight");
});
