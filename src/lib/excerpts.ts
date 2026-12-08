import { excerptDigest } from "./excerpt-anchor";
import type { ExcerptAnchor } from "./types";

export type SourceSection = {
  text: string;
  location?: string;
  context?: string;
  isTableRow?: boolean;
};

type Excerpt = { text: string; location: string; score: number; anchor: ExcerptAnchor };

const maxResults = 3;
const divider = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/u;
const linkOnly = /^\s*(?:[-*+]\s+)?\[[^\]]+\]\([^)]+\)\s*$/u;
const maxCharacters = 360;
// 링크 레이블 안의 공백이나 주소가 한 인용의 양쪽으로 나뉘지 않게 토큰 하나로 읽는다.
const markdownLink = /!?\[([^\[\]\r\n]+)\]\((?:[^()\r\n]|\([^()\r\n]*\))*\)/gu;
const wordOrLink = new RegExp(markdownLink.source + "|[^\\s\\[\\]]+|[\\[\\]]", "gu");

/**
 * 대소문자나 유니코드 표기 차이가 있는 원문도 같은 검색어로 대조한다.
 * @example normalizeText("ＶＯＤ") // "vod"
 */
const normalizeText = (value: string) => value.normalize("NFKC").toLowerCase();

/**
 * 긴 원문은 문장 끝, 절 끝, 단어 끝 순으로 나눠 링크를 온전히 담은 연속 구간을 구한다.
 * @example quotePassages("이수를 확인합니다. 다음 과정으로 이동합니다.")
 */
const quotePassages = (passage: string): { text: string; offset: number }[] => {
  if (passage.length <= maxCharacters) return [{ text: passage, offset: 0 }];
  const parts: { text: string; offset: number }[] = [];
  // 경계의 공백만 제외하고 발췌문이 시작하는 원래 오프셋을 보존한다.
  const addPart = (from: number, to: number) => {
    const raw = passage.slice(from, to);
    const text = raw.trim();
    if (text) parts.push({ text, offset: from + raw.length - raw.trimStart().length });
  };
  let start = 0;
  let lastEnd = 0;
  let sentenceEnd = 0;
  let clauseEnd = 0;
  for (const match of passage.matchAll(wordOrLink)) {
    const word = match[0];
    const end = match.index + word.length;
    if (end - start > maxCharacters) {
      const cut = sentenceEnd > start ? sentenceEnd : clauseEnd > start ? clauseEnd : lastEnd;
      if (cut > start) addPart(start, cut);
      start = cut;
      if (end - start > maxCharacters && lastEnd > start) {
        addPart(start, lastEnd);
        start = lastEnd;
      }
      if (end - start > maxCharacters) start = match.index;
    }
    // 주소와 같이 단어 하나가 길이 한도를 초과하면 조각난 값을 인용하지 않는다.
    if (word.length > maxCharacters) start = end;
    if (/[.!?。！？][”’"')]*$/u.test(word)) sentenceEnd = end;
    if (/[,;:，；：]$/u.test(word)) clauseEnd = end;
    lastEnd = end;
  }
  if (lastEnd > start) addPart(start, lastEnd);
  return parts;
};

/**
 * 본문이나 소제목에서 확인되는 단어를 우선하고 파일명은 보조 단서로만 쓴다.
 * @example passageScore(["이수", "조건"], "95% 이상 시청", "이수 조건", "과정 안내")
 */
const passageScore = (terms: string[], body: string, context: string, title: string): number => {
  let direct = 0;
  let contextual = 0;
  let covered = 0;
  for (const term of terms) {
    const inBody = body.includes(term);
    const inContext = context.includes(term);
    if (inBody) direct++;
    if (inContext) contextual++;
    if (inBody || inContext || title.includes(term)) covered++;
  }
  const minimum = Math.max(Math.min(terms.length, 2), Math.ceil(terms.length / 2));
  if (!(direct || contextual) || covered < minimum) return 0;
  return covered * 10 + direct * 3 + contextual * 2;
};

/**
 * 질문과 맞는 원문을 파일당 세 곳까지 돌려준다. 같은 점수면 문서에 먼저 등장한 순서다.
 * Markdown은 가장 가까운 소제목과 표 머리글을 행의 문맥으로 사용한다.
 * @example selectExcerpts(["이수", "조건"], [{ text: "## 이수 조건\n영상을 끝까지 시청합니다." }], "교육.md")
 */
export const selectExcerpts = (terms: string[], sections: SourceSection[], fileName: string): Excerpt[] => {
  const keywords = [...new Set(terms.filter(Boolean).map(normalizeText))];
  if (!keywords.length) return [];
  const fileTitle = normalizeText(fileName);
  const matches: Excerpt[] = [];

  for (const [sectionIndex, section] of sections.entries()) {
    // 일반 텍스트 소제목과 설명을 함께 인용할 때 원본의 줄바꿈도 보존한다.
    const lines = section.isTableRow ? [section.text] : section.text.split(/(?<=\n)|(?<=\r)(?!\n)/u);
    const headings: string[] = [];
    let tableHeader = "";
    let fence = "";
    let nextLineStart = 0;
    for (const [index, rawLine] of lines.entries()) {
      const lineStart = nextLineStart;
      nextLineStart += rawLine.length;
      const line = rawLine.trim();
      const marker = line.match(/^(`{3,}|~{3,})/u)?.[1];
      if (marker && (!fence || (marker.startsWith(fence) && marker === line))) {
        fence = fence ? "" : marker;
        continue;
      }
      const heading = !fence && !section.isTableRow && line.match(/^(#{1,6})\s+(.+)$/u);
      if (heading) {
        headings.length = heading[1].length;
        headings[headings.length - 1] = heading[2].trim().slice(0, 160);
        tableHeader = "";
        continue;
      }
      if (!line.includes("|")) tableHeader = "";
      const nextLine = lines[index + 1]?.trim();
      if (!fence && line.includes("|") && nextLine && divider.test(nextLine)) {
        tableHeader = line.slice(0, 360);
        continue;
      }
      if (!/[\p{L}\p{N}]/u.test(line) || linkOnly.test(line)) continue;

      const nearestHeading = headings.at(-1);
      // 텍스트로 내보낸 문서와 PDF에서는 짧은 소제목 다음 줄에 실제 설명이 놓이기도 한다.
      const following = nextLine ? index + 1 : index + 2;
      const hasExplanation = !fence && /^[\p{L}\p{N}][\p{L}\p{N} ()·:/-]{0,59}$/u.test(line)
        && keywords.some(term => normalizeText(line).includes(term))
        && /^[\p{L}\p{N}].+[.!?。]$/u.test(lines[following]?.trim() ?? "");
      const passage = hasExplanation ? lines.slice(index, following + 1).join("").trim() : line;
      const lineNumber = hasExplanation ? `${index + 1}~${following + 1}번째 줄` : `${index + 1}번째 줄`;
      const position = !section.location || lines.length > 1 ? lineNumber : "";
      const location = [section.location, nearestHeading, position].filter(Boolean).join(" · ");
      const context = normalizeText([section.context, nearestHeading, tableHeader].join(" "));
      const title = fileTitle + " " + normalizeText(headings.slice(0, -1).join(" "));

      // 긴 줄의 뒤쪽에 검색어가 있어도 원문 그대로의 연속된 구간을 인용한다.
      for (const { text, offset } of quotePassages(passage)) {
        const visibleText = normalizeText(text.replace(markdownLink, "$1"));
        const score = passageScore(keywords, visibleText, context, title);
        if (!score || (matches.length === maxResults && score <= matches[maxResults - 1].score)) continue;
        const duplicate = matches.findIndex(item => item.text === text);
        if (duplicate !== -1) {
          if (matches[duplicate].score >= score) continue;
          matches.splice(duplicate, 1);
        }
        const start = lineStart + rawLine.length - rawLine.trimStart().length + offset;
        const anchor = { section: sectionIndex, start, end: start + text.length, digest: excerptDigest(text) };
        matches.push({ text, location, score, anchor });
        matches.sort((left, right) => right.score - left.score);
        if (matches.length > maxResults) matches.pop();
      }
    }
  }
  return matches;
};
