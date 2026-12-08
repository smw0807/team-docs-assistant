import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/excerpts/route";
import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import { listGoogleExcerptCandidates } from "@/lib/google/drive";
import { getConnection } from "@/lib/google/session";
import { parseSearch } from "@/lib/search";
import type { ExcerptSearchResult } from "@/lib/types";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/google/session", () => ({
  getConnection: vi.fn(),
  configuredDriveId: () => "team",
  accessToken: async () => "test-access-token",
}));

const fetchGoogle = vi.fn<typeof fetch>();
const request = (q: string) => GET(new Request("http://localhost/api/excerpts?" + new URLSearchParams({ q })));
const resource = (id: string) => ({
  id, name: id + ".md", mimeType: "text/plain", driveId: "team",
  modifiedTime: "2026-01-01T00:00:00Z", capabilities: { canDownload: true },
});

beforeEach(() => {
  vi.mocked(getConnection).mockResolvedValue({ configured: true, connected: true });
  vi.stubGlobal("fetch", fetchGoogle);
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); });

it("검색 색인에 없는 Markdown 표에서 인용하고 다운로드가 막힌 파일은 건너뛴다", async () => {
  const good = resource("handbook");
  const blocked = { ...resource("restricted"), capabilities: { canDownload: false } };
  const outside = { ...resource("outside"), driveId: "other" };
  const markdown = "## 모듈별 이수 조건\n\n| 학습 유형 | 완료 기준 |\n| --- | --- |\n| 실습 | 결과물을 제출합니다. |";
  fetchGoogle.mockImplementation(async input => {
    const url = new URL(String(input));
    if (url.pathname.endsWith("/files")) {
      const indexed = url.searchParams.get("q")?.includes("fullText contains");
      return Response.json({ files: indexed ? [] : [outside, blocked, good] });
    }
    if (url.pathname.endsWith("/restricted") && !url.searchParams.has("alt")) return Response.json(blocked);
    if (url.pathname.endsWith("/handbook")) {
      return url.searchParams.has("alt") ? new Response(markdown) : Response.json(good);
    }
    throw new Error("예상하지 않은 파일 접근");
  });
  const response = await request("모듈 이수 조건에 대해 알려줘");
  expect(response.headers.get("cache-control")).toContain("private, no-store");
  const data: ExcerptSearchResult = await response.json();
  expect(data.mode).toBe("google");
  expect(data.partial).toBe(true);
  expect(data.sources.map(source => source.file.id)).toEqual(["handbook"]);
  expect(data.sources[0].excerpts.some(passage => passage.text.includes("결과물을 제출합니다."))).toBe(true);
  for (const passage of data.sources[0].excerpts) {
    expect(passage.anchor.section).toBe(0);
    expect(matchesExcerptAnchor(markdown, passage.anchor)).toBe(true);
    expect(markdown.slice(passage.anchor.start, passage.anchor.end)).toBe(passage.text);
    expect(passage.location).toBeTruthy();
    expect(passage).not.toHaveProperty("score");
  }
  expect(fetchGoogle).toHaveBeenCalledTimes(5);
});

it("기간과 형식 필터를 유지하고 색인 순위가 높은 후보부터 최대 12개를 확인한다", async () => {
  const files = Array.from({ length: 13 }, (_, i) => resource(String(i)));
  const search = parseSearch("이번 주 마크다운 모듈 이수 조건에 대해 알려줘", new Date("2026-01-06T00:00:00Z"));
  fetchGoogle.mockResolvedValueOnce(Response.json({ files: [files[8]] }));
  fetchGoogle.mockResolvedValueOnce(Response.json({ files }));
  const result = await listGoogleExcerptCandidates(search);
  expect(result.files).toHaveLength(12);
  expect(result.files[0].id).toBe("8");
  expect(new Set(result.files.map(file => file.id)).size).toBe(12);
  expect(result.partial).toBe(true);
  const [indexed, recent] = fetchGoogle.mock.calls.map(([url]) => new URL(String(url)).searchParams);
  for (const params of [indexed, recent]) {
    expect(params.get("driveId")).toBe("team");
    expect(params.get("q")).toContain("mimeType = 'text/markdown'");
    expect(params.get("q")).toContain("modifiedTime >= '" + search.after + "'");
    expect(params.get("q")).toContain("modifiedTime < '" + search.before + "'");
  }
  expect(indexed.get("q")).toContain("fullText contains '모듈') or (name contains '이수'");
  expect(recent.get("orderBy")).toBe("modifiedTime desc");
});

it("인증이 만료된 경우 빈 결과 대신 재연결 오류를 반환한다", async () => {
  fetchGoogle.mockResolvedValueOnce(Response.json({ files: [resource("handbook")] }));
  fetchGoogle.mockResolvedValueOnce(Response.json({ files: [] }));
  fetchGoogle.mockResolvedValueOnce(Response.json({}, { status: 401 }));
  expect((await request("모듈 이수 조건을 알려줘")).status).toBe(401);
});

it("내용을 찾을 단어가 없으면 드라이브를 조회하지 않는다", async () => {
  const response = await request("알려줘");
  expect(await response.json()).toEqual({ mode: "google", sources: [], partial: false });
  expect(fetchGoogle).not.toHaveBeenCalled();
  expect((await request("")).status).toBe(400);
  expect((await request("가".repeat(501))).status).toBe(400);
});

it("데모에서도 Markdown 표의 인용과 출처를 반환하며 일치하지 않는 질문은 비워 둔다", async () => {
  vi.mocked(getConnection).mockResolvedValue({ configured: true, connected: false });
  const response = await request("마크다운 문구 검토 담당자를 알려줘");
  const data: ExcerptSearchResult = await response.json();
  expect(data.mode).toBe("demo");
  expect(data.sources[0].file.id).toBe("demo-release-checklist");
  expect(data.sources[0].excerpts.some(({ text }) => text.includes("제품팀"))).toBe(true);
  const none = await request("마크다운 오로라빙하에 대해 알려줘");
  expect((await none.json()).sources).toEqual([]);
  expect(fetchGoogle).not.toHaveBeenCalled();
});
