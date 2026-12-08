import { describe, expect, it } from "vitest";
import { selectExcerpts } from "@/lib/excerpts";
import { isContentQuestion, parseSearch } from "@/lib/search";

describe("한국어 내용 질문", () => {
  it.each([
    ["모듈 이수 조건에 대해 알려줘", ["모듈", "이수", "조건"]],
    ["모듈 이수 조건이 뭔가요?", ["모듈", "이수", "조건"]],
    ["릴리스 담당자가 누구야?", ["릴리스", "담당자"]],
    ["복지 신청 절차가 어떻게 돼", ["복지", "신청", "절차"]],
    ["릴리스 담당자가 누구인가요", ["릴리스", "담당자"]],
    ["이수 조건이 뭐예요", ["이수", "조건"]],
    ["이수 조건을 발췌해서 보여줘", ["이수", "조건"]],
    ["온보딩 내용을 보여줘", ["온보딩"]],
    ["스프레드시트에서 교육 일정을 알려 주세요", ["교육", "일정"]],
  ] as const)("%s에서 주제어를 남긴다", (query, terms) => {
    expect(isContentQuestion(query)).toBe(true);
    expect(parseSearch(query).terms).toEqual(terms);
  });

  it.each([
    "온보딩 가이드 찾아줘", "최근 회의록 보여줘", "지난주에 수정한 온보딩 PDF 찾아줘?",
    "learning-course-modules.md", "관련 문서 알려줘", "휴가 관련 자료가 있나요?",
  ])("%s는 기존 파일 목록에서 찾는다", query => {
    expect(isContentQuestion(query)).toBe(false);
  });

  it("질문에 지정한 형식과 수정 기간을 유지한다", () => {
    expect(parseSearch("어제 수정한 Markdown에서 이수 조건을 알려줘", new Date("2026-12-01T02:00:00Z")))
      .toMatchObject({ kind: "markdown", terms: ["이수", "조건"], after: "2026-11-29T15:00:00.000Z" });
  });
});

describe("출처가 있는 원문 발췌", () => {
  it("조건이 소제목과 열 이름에 있어도 해당 표의 데이터 행을 위치와 함께 인용한다", () => {
    const text = [
      "# 학습", "## 모듈별 화면과 이수 조건", "형식 | 이수를 기록하는 시점", ":--- | ---:",
      "읽기 | 본문을 3회 읽은 뒤", "실습 | 결과 제출 후", "동영상 | 끝까지 시청", "시험 | 80점 이상",
      "## 문의", "전화 | 교육팀",
    ].join("\r\n");
    const found = selectExcerpts(["모듈", "이수", "조건"], [{ text }], "guide.md");
    expect(found.map(hit => hit.text)).toEqual(["읽기 | 본문을 3회 읽은 뒤", "실습 | 결과 제출 후", "동영상 | 끝까지 시청"]);
    expect(found[0].location).toBe("모듈별 화면과 이수 조건 · 5번째 줄");
    for (const hit of found) expect(text).toContain(hit.text);
  });

  it("시트의 열 이름, 행 내용과 셀 위치를 함께 사용한다", () => {
    const sections = [
      { text: "기초 교육\t월요일\t개발팀", context: "과정\t일정\t담당자", location: "여름 · 3행" },
      { text: "보안 교육\t수요일\t운영팀", context: "과정\t일정\t담당자", location: "여름 · 4행" },
    ];
    const found = selectExcerpts(["보안", "담당자"], sections, "교육 일정");
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ text: sections[1].text, location: "여름 · 4행" });
  });

  it("제목만 일치하는 문서나 소제목·링크만 있는 구간은 답으로 쓰지 않는다", () => {
    const sections = [{ text: "일정은 금요일입니다.\n## 모듈 이수\n- [모듈 이수](#guide)\n## 부록\n용어 목록입니다." }];
    expect(selectExcerpts(["모듈", "이수"], sections, "모듈 이수.md")).toEqual([]);
    expect(selectExcerpts([], sections, "이수")).toEqual([]);
  });

  it("관련 단어가 많은 구간을 우선하고 중복 인용은 하나로 합친다", () => {
    const secondary = { text: "수료는 5월에 확인합니다.", context: "등록 기간", location: "3쪽" };
    const best = { text: "수료 등록 기간은 5월 1일부터 10일까지입니다.", location: "4쪽" };
    const found = selectExcerpts(["수료", "등록", "기간"], [secondary, best, best], "학사 안내");
    expect(found.map(hit => hit.text)).toEqual([best.text, secondary.text]);
  });

  it("긴 문단 후반에 있는 용어도 원래 표기와 길이 제한을 유지해 인용한다", () => {
    const text = "팀에서 사용하는 안내서입니다. ".repeat(70) + "기준은 ＶＯＤ 시청률 95% 이상입니다.";
    const [hit] = selectExcerpts(["vod", "시청률"], [{ text, location: "5쪽" }], "학습");
    expect(hit.text).toContain("ＶＯＤ 시청률 95%");
    expect(text).toContain(hit.text);
    expect(hit.text.length).toBeLessThanOrEqual(360);
    expect(hit.location).toBe("5쪽");
  });

  it("인용 길이를 넘기는 Markdown 링크의 레이블과 목적지 사이를 자르지 않는다", () => {
    const sentence = "이수 조건은 실습 과제 제출입니다.";
    const prefix = "단계별 자료를 먼저 읽어주세요. ".repeat(16) + sentence;
    const link = "[모듈 진행 현황과 확인 담당자](./" + "long-path/".repeat(18) + "학사일정.md)";
    const body = prefix + " " + link + "에서 일정을 확인합니다.";
    const found = selectExcerpts(["이수", "조건"], [{ text: body }], "guide.md");
    expect(found[0].text.endsWith(sentence)).toBe(true);
    const [withLink] = selectExcerpts(["담당자"], [{ text: body }], "guide.md");
    expect(withLink.text).toContain(link);
    expect(selectExcerpts(["학사일정"], [{ text: body }], "guide.md")).toEqual([]);
  });

  it("셀 안의 줄바꿈을 보존하고 쪽수·행 번호는 검색어의 근거에서 제외한다", () => {
    const row = { text: "과정 A\t아래 두 조건을 확인\n과제 제출 후 통과", location: "첫 번째 시트 · 53행", isTableRow: true };
    expect(selectExcerpts(["과정", "제출"], [row], "학생 과정")[0]).toMatchObject({ text: row.text, location: row.location });
    expect(selectExcerpts(["53"], [row], "기록")).toEqual([]);
    expect(selectExcerpts(["쪽"], [{ text: "나중에 전달합니다.", location: "5쪽" }], "기록")).toEqual([]);
  });

  it("일반 텍스트의 짧은 소제목은 이어지는 설명까지 원래 줄바꿈으로 인용한다", () => {
    const text = "연수 안내\r\n모듈 이수 조건\r\n\r\n과제를 제출하면 다음 단원으로 넘어갑니다.";
    const [hit] = selectExcerpts(["모듈", "이수", "조건"], [{ text }], "guide");
    expect(hit.text).toBe(text.slice(text.indexOf("모듈")));
    expect(hit.location).toBe("2~4번째 줄");
  });
});
