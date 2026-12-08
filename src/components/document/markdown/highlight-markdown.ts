import type { Element, ElementContent, Root, Text } from "hast";
import { decodeString } from "micromark-util-decode-string";
import type { Plugin } from "unified";
import type { ExcerptAnchor } from "@/lib/types";

const highlightProperties = { className: ["excerpt-highlight"], tabIndex: -1 };

/**
 * 표시 문자열에서 선택된 구간만 mark로 감싸고 나머지 문자는 보존한다.
 * @example markedText("앞 구절 뒤", 2, 4)
 */
const markedText = (value: string, start: number, end: number): ElementContent[] => {
  const nodes: ElementContent[] = [];
  if (start > 0) nodes.push({ type: "text", value: value.slice(0, start) });
  nodes.push({
    type: "element", tagName: "mark", properties: highlightProperties,
    children: [{ type: "text", value: value.slice(start, end) }],
  });
  if (end < value.length) nodes.push({ type: "text", value: value.slice(end) });
  return nodes;
};

/**
 * Markdown 이스케이프나 서식이 사라진 경우에도 원문과 대응되는 앞뒤 문자열 경계를 보존한다.
 * @example markTextNode({ type: "text", value: "A & B" }, "A &amp; B", 8, 9)
 */
const markTextNode = (node: Text, raw: string, start: number, end: number): ElementContent[] | undefined => {
  const { value } = node;
  if (raw === value) return markedText(value, start, end);
  // 범위가 이스케이프나 문자 참조의 중간에 걸치면 표시되는 문자 단위로 넓힌다.
  for (const token of raw.matchAll(/\\[^\r\n]|&[#\da-z]+;/giu)) {
    if (token.index >= end) break;
    const tokenEnd = token.index + token[0].length;
    if (tokenEnd <= start || decodeString(token[0]) === token[0]) continue;
    if (token.index < start) start = token.index;
    if (tokenEnd > end) end = tokenEnd;
  }
  const before = decodeString(raw.slice(0, start));
  const after = decodeString(raw.slice(end));
  const throughEnd = decodeString(raw.slice(0, end));
  const fromStart = decodeString(raw.slice(start));
  const left = value.startsWith(before) ? before.length
    : value.endsWith(fromStart) ? value.length - fromStart.length : 0;
  const right = value.endsWith(after) ? value.length - after.length
    : value.startsWith(throughEnd) ? throughEnd.length : value.length;
  if (left < right) return markedText(value, left, right);
};

/**
 * 파서가 기록한 원문 위치에서만 표 행 또는 글자를 표시한다. HTML 소스는 탐색 대상에서 제외한다.
 * @example <Markdown rehypePlugins={[[highlightMarkdown, anchor]]}>{text}</Markdown>
 */
export const highlightMarkdown: Plugin<[ExcerptAnchor], Root> = (anchor) => (tree, file) => {
  const source = String(file);
  let found = false;

  // 실제 표시되는 노드만 살펴보고 발췌 범위와 겹치는 자식 노드를 교체한다.
  const visitChildren = (parent: Element | Root) => {
    for (let i = 0; i < parent.children.length; i++) {
      const node = parent.children[i];
      const start = node.position?.start.offset;
      const end = node.position?.end.offset;
      if (start !== undefined && end !== undefined) {
        if (end <= anchor.start || start >= anchor.end) continue;
        if (node.type === "text" && node.value.trim()) {
          const parts = markTextNode(node, source.slice(start, end),
            Math.max(start, anchor.start) - start, Math.min(end, anchor.end) - start);
          if (!parts) continue;
          parent.children.splice(i, 1, ...parts);
          i += parts.length - 1;
          found = true;
          continue;
        }
        if (node.type === "element" && node.tagName === "tr" && anchor.start <= start && end <= anchor.end) {
          Object.assign(node.properties, highlightProperties);
          found = true;
          continue;
        }
        if (node.type === "element" && node.tagName === "code") {
          const child = node.children[0];
          if (child?.type === "text" && !child.position) {
            // 코드 블록의 텍스트에는 별도 위치가 없어서 펜스 안에서 코드 본문의 시작을 구한다.
            const code = child.value.replace(/\n$/u, "");
            const raw = source.slice(start, end);
            const codeStart = raw.indexOf(code);
            if (code && codeStart >= 0 && raw.lastIndexOf(code) === codeStart) {
              const left = Math.max(0, anchor.start - start - codeStart);
              const right = Math.min(code.length, anchor.end - start - codeStart);
              if (left < right) {
                node.children = markedText(child.value, left, right);
                found = true;
              }
            } else {
              Object.assign(node.properties, highlightProperties);
              found = true;
            }
            continue;
          }
        }
        if (node.type === "element" && node.tagName === "img") {
          const wrapper: Element = { type: "element", tagName: "mark", properties: highlightProperties, children: [node] };
          parent.children[i] = wrapper;
          found = true;
          continue;
        }
      }
      if (node.type === "element") visitChildren(node);
    }
  };
  visitChildren(tree);
  if (!found) tree.children.unshift({
    type: "element", tagName: "p", properties: { role: "status", className: ["doc-edit-note"] },
    children: [{ type: "text", value: "현재 문서에서 발췌 위치를 찾을 수 없습니다." }],
  });
};
