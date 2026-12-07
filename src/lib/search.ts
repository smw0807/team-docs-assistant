import type { FileKind } from "./types";

type Search = {
  terms: string[];
  kind?: FileKind;
  after?: string;
  before?: string;
};

const dayMs = 86_400_000;
const seoulOffset = 9 * 3_600_000;

// Calendar periods use Seoul local time, independent of the server's timezone.
function dateWindow(input: string, now: Date) {
  const inSeoul = new Date(now.getTime() + seoulOffset);
  const today = Date.UTC(inSeoul.getUTCFullYear(), inSeoul.getUTCMonth(), inSeoul.getUTCDate()) - seoulOffset;
  const weekStart = today - ((inSeoul.getUTCDay() + 6) % 7) * dayMs;
  const monthStart = (offset: number) =>
    Date.UTC(inSeoul.getUTCFullYear(), inSeoul.getUTCMonth() + offset, 1) - seoulOffset;
  const ranges: [RegExp, number, number][] = [
    [/지난\s*주|저번\s*주/, weekStart - 7 * dayMs, weekStart],
    [/이번\s*주|금주/, weekStart, weekStart + 7 * dayMs],
    [/지난\s*달|저번\s*달/, monthStart(-1), monthStart(0)],
    [/이번\s*달|이달/, monthStart(0), monthStart(1)],
    [/오늘/, today, today + dayMs],
    [/어제/, today - dayMs, today],
  ];
  const recent = input.match(/(?:최근|지난)\s*(\d{1,3})\s*일/);
  if (recent && Number(recent[1]) > 0) {
    ranges.unshift([new RegExp(recent[0]), today - (Number(recent[1]) - 1) * dayMs, today + dayMs]);
  }
  for (const [pattern, start, end] of ranges) {
    if (pattern.test(input)) {
      return {
        input: input.replace(pattern, " "),
        after: new Date(start).toISOString(),
        before: new Date(end).toISOString(),
      };
    }
  }
  return { input };
}

const stopwords = new Set([
  "공유", "드라이브", "문서", "문서들", "자료", "파일", "파일들", "목록", "최근", "최신", "새로운",
  "검색", "검색해", "찾아", "찾아줘", "찾아주세요", "찾기", "보여", "보여줘", "보여주세요",
  "알려줘", "알려주세요", "추천해줘", "보고", "싶어", "싶어요", "줘", "주세요", "해줘", "빠르게",
  "관련", "관련된", "관련해서", "대한", "관한", "있는", "있는지", "좀", "내", "내가", "한", "된",
  "수정", "수정한", "수정된", "수정했던", "업데이트", "업데이트한", "업데이트된", "변경한", "변경된",
  "작성한", "작성된", "만든", "만들어진", "정리한", "정리된", "전체", "모든", "모두", "전부",
  "에", "의", "만", "중", "중에", "중에서", "에서", "동안", "검색해줘", "검색해주세요",
]);

const formatTerms: [FileKind, RegExp][] = [
  ["sheet", /(?:(?:google|구글)\s*)?(?:스프레드\s*시트|시트|\bspreadsheets?\b|\bsheets?\b)(?:으로|에서|로|만|를|을)?/],
  ["markdown", /(?:마크다운|\bmarkdown\b|\bmd\b)(?:으로|에서|로|만|를|을)?/],
  ["pdf", /(?:\bpdf\b|피디에프)(?:으로|에서|로|만|를|을)?/],
  ["doc", /(?:(?:구글|google)\s*(?:문서|docs?)|\bdocs\b)(?:으로|에서|로|만|를|을)?/],
];

export function parseSearch(query: string, now = new Date()): Search {
  let input = query.normalize("NFKC").toLowerCase().trim();
  let kind: Search["kind"];
  if (/\S\.(?:md|markdown)(?=\s|$)/u.test(input)) {
    // Keep the whole filename as a search term for Drive's prefix-based name lookup.
    kind = "markdown";
  } else {
    const format = formatTerms.find(([, pattern]) => pattern.test(input));
    if (format) {
      kind = format[0];
      input = input.replace(format[1], " ");
    }
  }
  const { input: keywords, after, before } = dateWindow(input, now);
  const terms = (keywords.match(/[\p{L}\p{N}]+(?:[._-][\p{L}\p{N}]+)*/gu) ?? [])
    .filter((word) => !stopwords.has(word))
    .map((word) => word.replace(/(?<=[가-힣])(?:에서|으로|에도|들을|들은|들이|만을|은|는|을|를|에|만)$/u, ""))
    .filter((word) => word && !stopwords.has(word));
  return { terms: [...new Set(terms)], kind, after, before };
}
