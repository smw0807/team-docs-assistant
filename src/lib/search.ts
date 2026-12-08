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

const findFiles = /(?:찾아|검색해|추천해)\s*(?:줘|주세요|줄래(?:요)?|줄\s*수\s*있어(?:요)?)?$/u;
const fileAsObject = /(?:파일|문서|자료|목록|파일명|문서명|파일\s*이름|문서\s*이름)(?:들)?(?:이|가|을|를|은|는|만)?\s*(?:알려|보여|있|없|뭐|무엇|어디)/u;
const contentRequest = /(?:알려|설명해|정리해|요약해|발췌해|인용해)\s*(?:줘|주세요|줄래|줄래요|줄\s*수\s*있어(?:요)?)$/u;
const showPassage = /(?:내용|본문|문단|구절|문장|항목|근거|조건)(?:을|를|만)?\s*(?:보여|찾아)\s*(?:줘|주세요)$/u;
const askForQuote = /(?:발췌|인용)해서\s*(?:보여\s*)?(?:줘|주세요)$/u;
const questionEnding = /(?:뭐야|뭐예요|뭔가요|무엇인가요|뭔지|누구야|누구예요|언제야|어떻게\s*(?:돼|돼요|되죠)|인가요|나요|습니까)$/u;
const questionFillers = new Set([
  "대해", "대해서", "관해", "관해서", "내용", "본문", "구절", "문단", "문장", "일부", "근거",
  "뭐야", "뭐예요", "뭔가요", "뭐", "무엇", "무엇인가요", "어떻게", "누가", "누구", "누구야", "누구예요", "언제",
  "어떤", "어디", "왜", "뭔지", "해야", "해", "하나요", "되나요", "돼", "돼요", "되죠", "할", "수", "있어", "있어요",
]);

/**
 * 파일 목록을 요청하는 표현과 본문의 답을 묻는 표현을 구별한다.
 * @example isContentQuestion("모듈 이수 조건에 대해 알려줘") // 본문 발췌 요청
 */
export const isContentQuestion = (query: string): boolean => {
  const input = query.normalize("NFKC").trim();
  const statement = input.replace(/[?!.。]+$/u, "").trim();
  if (showPassage.test(statement) || askForQuote.test(statement)) return true;
  if (findFiles.test(statement) || fileAsObject.test(statement)) return false;
  return input.endsWith("?") || contentRequest.test(statement) || questionEnding.test(statement);
};

/**
 * 검색어나 질문에서 파일 형식, 서울 기준 수정 기간, 본문 검색에 쓸 핵심어를 구한다.
 * @example parseSearch("모듈 이수 조건에 대해 알려줘").terms // ["모듈", "이수", "조건"]
 */
export const parseSearch = (query: string, now = new Date()): Search => {
  let input = query.normalize("NFKC").toLowerCase().trim();
  const question = isContentQuestion(input);
  if (question) input = input.replace(/[?!.。]+$/u, "").trim().replace(contentRequest, " ").replace(askForQuote, " ");
  let kind: Search["kind"];
  if (/\S\.(?:md|markdown)(?=\s|$)/u.test(input)) {
    // Drive의 파일명 검색에 전달할 수 있도록 확장자를 포함한 이름을 유지한다.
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
    .filter((word) => !stopwords.has(word) && !(question && questionFillers.has(word)))
    .map((word) => word.replace(/(?<=[가-힣])(?:에서|으로|에도|들을|들은|들이|만을|은|는|을|를|에|만)$/u, ""))
    .map((word) => question ? word.replace(/(?<=[\p{L}\p{N}]{2})(?:인가요|이야|이|가|의)$/u, "") : word)
    .filter((word) => word && !stopwords.has(word) && !(question && questionFillers.has(word)));
  return { terms: [...new Set(terms)], kind, after, before };
};
