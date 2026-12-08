import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cookies } from "next/headers";
import { HttpError } from "./errors";
import type { SourceSection } from "./excerpts";
import { parseSearch } from "./search";
import type { DriveFile, EditableDocument, ParagraphEdit } from "./types";

type Sample = {
  id: string;
  name: string;
  kind: DriveFile["kind"];
  author: string;
  hoursAgo: number;
  paragraphs: string[];
};

const samples: Sample[] = [
  {
    id: "demo-brand", name: "브랜드 디자인 가이드", kind: "doc", author: "김서연", hoursAgo: 1,
    paragraphs: [
      "우리 팀의 브랜드가 제품과 커뮤니케이션 전반에서 일관된 인상을 줄 수 있도록 색상, 서체, 이미지 사용 기준을 정리했습니다.",
      "브랜드의 목소리",
      "읽는 사람이 다음 행동을 쉽게 결정할 수 있도록 짧고 구체적으로 씁니다. 화면에 쓰는 단어는 고객 인터뷰에서 실제로 들은 표현을 먼저 검토합니다.",
      "색상과 타이포그래피",
      "기본 배경은 따뜻한 흰색을 사용합니다. 짙은 녹색은 주요 버튼과 강조할 정보에 적용하고, 한 화면에서는 핵심 행동 하나에만 강조색을 사용합니다.",
      "디자인 리뷰",
      "새로운 화면을 배포하기 전에는 모바일에서 제목 줄바꿈, 본문 대비, 키보드 포커스를 확인합니다. 변경 예시는 디자인 리뷰 문서에 남깁니다.",
    ],
  },
  {
    id: "demo-weekly", name: "제품팀 주간 회의록", kind: "doc", author: "박지훈", hoursAgo: 3,
    paragraphs: [
      "이번 주 제품팀은 온보딩 흐름과 문서 검색 결과를 함께 살펴봤습니다. 사용자가 첫 문서를 찾는 데 걸리는 시간을 줄이는 것이 이번 주 목표입니다.",
      "논의한 내용",
      "검색 결과에 파일 형식과 수정자를 함께 표시하면 비슷한 제목을 구분하기 쉽다는 의견이 있었습니다. 신규 팀원 세 명이 참여한 테스트 결과도 같은 방향이었습니다.",
      "결정 사항",
      "빠른 검색에는 실제로 자주 쓰는 요청 세 가지를 배치합니다. 사용자 테스트에서는 첫 결과를 열기까지 걸린 시간과 뒤로 돌아간 횟수를 기록합니다.",
      "다음 회의 전까지",
      "디자인팀은 결과 카드 두 가지를 준비하고, 개발팀은 샘플 드라이브에서 권한과 미리보기 동작을 점검합니다.",
    ],
  },
  {
    id: "demo-roadmap", name: "4분기 제품 로드맵", kind: "pdf", author: "이수민", hoursAgo: 6,
    paragraphs: [
      "분기 목표는 팀원이 필요한 자료를 한곳에서 찾고, 같은 문서에서 후속 작업을 이어갈 수 있게 하는 것입니다.",
      "10월 | 검색 경험 개선", "팀별 공유 드라이브를 연결하고 문서명, 본문 키워드, 최근 수정일을 조합한 검색을 제공합니다.",
      "11월 | 열람과 협업", "검색 결과에서 PDF와 Google 문서를 바로 열고, 편집 권한에 따라 필요한 동작을 표시합니다.",
      "12월 | 검증과 확장", "제품팀과 디자인팀에서 시범 운영하고 검색 성공률과 문서 수정 완료율을 확인합니다.",
    ],
  },
  {
    id: "demo-onboarding", name: "팀 온보딩 가이드", kind: "doc", author: "최민지", hoursAgo: 24,
    paragraphs: [
      "팀에 오신 것을 환영합니다. 첫 주에는 함께 일할 사람을 만나고, 팀의 자료를 스스로 찾을 수 있는 환경을 준비합니다.",
      "첫날 준비",
      "회사 계정으로 로그인한 뒤 팀 공유 드라이브와 일정에 접근할 수 있는지 확인해 주세요. 접근 권한이 필요하면 담당 멘토에게 알려 주세요.",
      "팀의 문서 읽기",
      "브랜드 디자인 가이드와 최근 제품팀 주간 회의록을 먼저 읽어 보세요. 궁금한 점은 첫 일대일 미팅에서 함께 이야기합니다.",
      "첫 주 마무리",
      "작은 개선 과제 하나를 골라 담당자와 짝을 지어 진행합니다. 금요일에는 첫 주에 발견한 질문을 온보딩 회고에 남겨 주세요.",
    ],
  },
  {
    id: "demo-interview", name: "사용자 인터뷰 요약", kind: "pdf", author: "정유진", hoursAgo: 48,
    paragraphs: [
      "팀 문서를 자주 찾는 구성원 여섯 명을 만나 검색 습관과 결과를 판단하는 기준을 살펴봤습니다.",
      "발견 1 | 제목을 기억하는 방식", "참여자는 파일명 전체보다 프로젝트명, 작성자, 회의 주제처럼 상황을 설명하는 단어로 검색을 시작했습니다.",
      "발견 2 | 최신성 판단", "비슷한 제목의 문서가 여럿이면 마지막 수정 시각과 담당자를 보고 먼저 열 파일을 골랐습니다.",
      "다음 실험", "검색 결과에 수정자와 파일 유형을 추가한 뒤, 같은 문서를 다시 찾는 과제에서 소요 시간을 비교합니다.",
    ],
  },
  {
    id: "demo-training-plan", name: "팀 교육 일정표", kind: "sheet", author: "최민지", hoursAgo: 36,
    paragraphs: [
      "팀 교육 일정표", "과정, 진행 일자, 진행 방식, 담당자",
      "팀 도구 안내 · 1주차 월요일 · 실습 · 최민지",
      "서비스 흐름 · 1주차 수요일 · 워크숍 · 박지훈",
      "디자인 리뷰 · 2주차 화요일 · 사례 토론 · 김서연",
      "운영 인수인계 · 2주차 목요일 · 실습 · 김현우",
    ],
  },
  {
    id: "demo-release-checklist", name: "release-checklist.md", kind: "markdown", author: "박지훈", hoursAgo: 42,
    paragraphs: [
      "# 릴리스 체크리스트",
      "팀에서 변경 사항을 배포하기 전에 확인하는 항목입니다.",
      "## 배포 전",
      "- 주요 사용자 흐름을 확인합니다.\n- 이전 버전에서 작성한 문서를 열어 봅니다.",
      "## 확인 담당자",
      "| 항목 | 담당 |\n| --- | --- |\n| 기능 검증 | 개발팀 |\n| 문구 검토 | 제품팀 |",
    ],
  },
  {
    id: "demo-operations", name: "서비스 운영 매뉴얼", kind: "doc", author: "김현우", hoursAgo: 96,
    paragraphs: [
      "서비스 운영 담당자가 매일 확인하는 지표와 문의 대응 절차를 정리합니다.",
      "일일 점검", "오전에는 전날의 오류 기록과 문의함을 확인합니다. 영향받은 기능과 최초 발생 시각을 운영 기록에 적습니다.",
      "담당자 인계", "재현 조건과 확인한 결과를 함께 전달합니다. 해결 후에는 대응 과정에서 알게 된 내용을 이 문서에 반영합니다.",
    ],
  },
  {
    id: "demo-design-review", name: "디자인 리뷰 체크리스트", kind: "doc", author: "김서연", hoursAgo: 168,
    paragraphs: [
      "개발 전달 전 디자인 파일과 프로토타입에서 확인할 항목입니다.",
      "사용자 흐름", "기본 흐름 외에도 빈 화면, 불러오는 중, 오류, 권한 부족 상태가 준비됐는지 확인합니다.",
      "접근성과 문구", "키보드로 주요 동작을 완료할 수 있는지, 버튼 문구가 수행할 동작을 설명하는지 확인합니다.",
    ],
  },
  {
    id: "demo-writing", name: "콘텐츠 작성 원칙", kind: "doc", author: "한지우", hoursAgo: 216,
    paragraphs: [
      "팀에서 사용자에게 전달하는 안내 문구의 기준을 모았습니다.",
      "문장의 시작", "읽는 사람이 알고 싶은 결론을 먼저 씁니다. 한 문장에는 하나의 동작을 담고, 버튼은 동사로 끝냅니다.",
      "오류 안내", "어떤 작업에서 문제가 발생했는지 설명한 뒤 다시 시도하거나 권한을 요청하는 방법을 알려 줍니다.",
    ],
  },
  {
    id: "demo-launch", name: "신규 기능 출시 계획", kind: "doc", author: "이수민", hoursAgo: 312,
    paragraphs: [
      "새 검색 기능을 팀에 공개하기 위한 일정과 역할을 정리합니다.",
      "출시 준비", "시험 운영 중 들어온 요청을 확인하고, 자주 묻는 질문에 답할 수 있도록 안내 문서를 준비합니다.",
      "출시 후 확인", "첫 주에는 오류 발생률과 검색 결과 선택률을 매일 확인합니다. 회고에서 다음 개선 항목을 결정합니다.",
    ],
  },
];

const cookieName = "team_docs_sample";
const sampleStore = join(tmpdir(), "team-docs-assistant-demo-v1");
const baseRevision = 0;
type Snapshot = { version: number; paragraphs: string[]; modifiedTime: string };

export async function sampleSession(create = false): Promise<string | undefined> {
  const jar = await cookies();
  const value = jar.get(cookieName)?.value;
  if (value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value)) return value;
  if (!create) return;
  const id = randomUUID();
  jar.set(cookieName, id, {
    path: "/", httpOnly: true, sameSite: "lax", maxAge: 30 * 86400,
    secure: process.env.APP_URL?.startsWith("https://") ?? false,
  });
  return id;
}

function findSample(id: string): Sample {
  const sample = samples.find((item) => item.id === id);
  if (!sample) throw new HttpError(404, "문서를 찾을 수 없습니다.");
  return sample;
}

async function latest(sample: Sample, session?: string): Promise<Snapshot> {
  if (session) {
    const dir = join(sampleStore, session, sample.id);
    let entries: string[] = [];
    try {
      entries = await readdir(dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const version = entries.reduce((max, file) => {
      const match = /^(\d+)\.json$/.exec(file);
      return match ? Math.max(max, Number(match[1])) : max;
    }, baseRevision);
    if (version > baseRevision) {
      return JSON.parse(await readFile(join(dir, `${version}.json`), "utf8")) as Snapshot;
    }
  }
  const hour = 3_600_000;
  return {
    version: baseRevision, paragraphs: sample.paragraphs,
    modifiedTime: new Date(Math.floor(Date.now() / hour) * hour - sample.hoursAgo * hour).toISOString(),
  };
}

function metadata(sample: Sample, state: Snapshot): DriveFile {
  return {
    id: sample.id, name: sample.name, kind: sample.kind, canEdit: sample.kind === "doc",
    modifiedTime: state.modifiedTime, lastModifiedBy: state.version > 0 ? "나" : sample.author,
  };
}

function asDocument(state: Snapshot): EditableDocument {
  return {
    revision: String(state.version),
    paragraphs: state.paragraphs.map((text, index) => ({
      key: String(index), text, editable: true, style: index % 2 === 1 ? "heading" : undefined,
    })),
  };
}

/**
 * 검색어나 미리 해석한 필터로 현재 브라우저의 샘플 목록을 조회한다.
 * @example const { files } = await listSamples("온보딩 문서 찾아줘");
 */
export const listSamples = async (query: string | ReturnType<typeof parseSearch>): Promise<{ files: DriveFile[] }> => {
  const session = await sampleSession();
  const search = typeof query === "string" ? parseSearch(query) : query;
  const rows = await Promise.all(samples.map(async (sample) => {
    const state = await latest(sample, session);
    const file = metadata(sample, state);
    const haystack = [file.name, file.lastModifiedBy, ...state.paragraphs].join(" ").normalize("NFKC").toLowerCase();
    const matches = (!search.kind || search.kind === file.kind)
      && (!search.after || file.modifiedTime >= search.after)
      && (!search.before || file.modifiedTime < search.before)
      && search.terms.every((term) => haystack.includes(term));
    return matches ? file : undefined;
  }));
  return {
    files: rows.filter((file): file is DriveFile => Boolean(file))
      .sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime)),
  };
};

export async function getSample(id: string): Promise<DriveFile> {
  const sample = findSample(id);
  return metadata(sample, await latest(sample, await sampleSession()));
}

export async function previewSample(id: string): Promise<Buffer> {
  const sample = findSample(id);
  if (sample.kind === "markdown") return Buffer.from(sample.paragraphs.join("\n\n"), "utf8");
  if (sample.kind === "doc") throw new HttpError(415, "샘플 Google 문서는 본문 보기에서 열 수 있습니다.");
  return readFile(join(process.cwd(), "public", "samples", `${sample.id}.pdf`));
}

/**
 * 뷰어에 표시되는 샘플 원문과 현재 쿠키에 저장된 최신 문단에서 발췌할 텍스트를 읽는다.
 * @example const sections = await readSampleExcerptSource("demo-onboarding");
 */
export const readSampleExcerptSource = async (id: string): Promise<SourceSection[]> => {
  const sample = findSample(id);
  if (sample.kind === "markdown") return [{ text: (await previewSample(id)).toString("utf8") }];
  if (sample.kind !== "doc") {
    const { readPdfExcerptSource } = await import("./pdf-excerpt-source");
    return readPdfExcerptSource(await previewSample(id));
  }
  const document = asDocument(await latest(sample, await sampleSession()));
  const sections: SourceSection[] = [];
  let heading = "";
  for (const [index, paragraph] of document.paragraphs.entries()) {
    if (paragraph.style === "heading") heading = paragraph.text.trim().slice(0, 160);
    else sections.push({
      text: paragraph.text,
      context: heading,
      location: [heading, `${index + 1}번째 문단`].filter(Boolean).join(" · "),
    });
  }
  return sections;
};

export async function readSample(id: string): Promise<EditableDocument> {
  const sample = findSample(id);
  if (sample.kind !== "doc") throw new HttpError(415, "이 파일은 뷰어에서 열 수 있습니다.");
  return asDocument(await latest(sample, await sampleSession(true)));
}

export async function saveSample(id: string, revision: string, edits: ParagraphEdit[]): Promise<EditableDocument> {
  const sample = findSample(id);
  if (sample.kind !== "doc") throw new HttpError(403, "이 파일은 읽기 전용입니다.");
  const session = await sampleSession();
  if (!session) throw new HttpError(409, "샘플 세션이 만료되었습니다. 문서를 다시 열어 주세요.");
  const current = await latest(sample, session);
  const conflict = () => new HttpError(409, "다른 창에서 문서가 변경되었습니다. 최신 내용을 확인해 주세요.");
  if (String(current.version) !== revision) throw conflict();
  const paragraphs = [...current.paragraphs];
  for (const { key, text } of edits) {
    const index = Number(key);
    if (!Number.isInteger(index) || String(index) !== key || index < 0 || index >= paragraphs.length) {
      throw new HttpError(400, "편집할 문단을 찾을 수 없습니다.");
    }
    paragraphs[index] = text;
  }
  const next: Snapshot = { version: current.version + 1, modifiedTime: new Date().toISOString(), paragraphs };
  const dir = join(sampleStore, session, id);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temp = join(dir, randomUUID());
  await writeFile(temp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
  try {
    // Publish a fully written snapshot only if no writer has claimed the next revision.
    await link(temp, join(dir, `${next.version}.json`));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw conflict();
    throw error;
  } finally {
    await unlink(temp);
  }
  return asDocument(next);
}
