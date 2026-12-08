import { readFile } from "node:fs/promises";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as previewFile } from "@/app/api/files/[id]/preview/route";
import { readGoogleExcerptSource, readGoogleTextPreview } from "@/lib/google/excerpt-source";
import { getConnection } from "@/lib/google/session";
import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import { selectExcerpts } from "@/lib/excerpts";

vi.mock("@/lib/google/session", () => ({
  getConnection: vi.fn(),
  accessToken: async () => "test-token",
  configuredDriveId: () => "team-drive",
}));

const upstream = vi.fn<typeof fetch>();
const markdown = {
  id: "file", name: "handbook.md", mimeType: "text/plain", driveId: "team-drive",
  modifiedTime: "2026-01-01T00:00:00Z", capabilities: { canEdit: false, canDownload: true },
};
const sheet = { ...markdown, mimeType: "application/vnd.google-apps.spreadsheet" };

beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  [markdown, "alt", "media", "/drive/v3/files/file"],
  [{ ...markdown, mimeType: "application/vnd.google-apps.document" }, "mimeType", "text/plain", "/drive/v3/files/file/export"],
] as const)("reads the first-party content of a read-only $0.mimeType source", async (resource, parameter, value, path) => {
  const text = "# 온보딩\n\n접근 권한을 확인합니다.";
  upstream.mockResolvedValueOnce(Response.json(resource)).mockResolvedValueOnce(new Response(text));
  expect(await readGoogleExcerptSource("file")).toEqual([{ text }]);
  const [input, init] = upstream.mock.calls[1];
  const url = new URL(String(input));
  expect(url.hostname).toBe("www.googleapis.com");
  expect(url.pathname).toBe(path);
  expect(url.searchParams.get(parameter)).toBe(value);
  expect(init?.cache).toBe("no-store");
});

it("preserves quoted CSV cell contents and cites actual row numbers including intervening empty rows", async () => {
  upstream.mockResolvedValueOnce(Response.json(sheet)).mockResolvedValueOnce(
    new Response('모듈명,이수 조건\r\n강의,"영상, ""95%""\n시청"\r\n,\r\n퀴즈,시험 통과'),
  );
  expect(await readGoogleExcerptSource("file")).toEqual([
    { text: '강의\t영상, "95%"\n시청', location: "첫 번째 시트 · 2행", context: "모듈명\t이수 조건", isTableRow: true },
    { text: "퀴즈\t시험 통과", location: "첫 번째 시트 · 4행", context: "모듈명\t이수 조건", isTableRow: true },
  ]);
  const url = new URL(String(upstream.mock.calls[1][0]));
  expect(url.searchParams.get("mimeType")).toBe("text/csv");
});

it("keeps a sheet's first data row when there is no recognizable header", async () => {
  upstream.mockResolvedValueOnce(Response.json(sheet)).mockResolvedValueOnce(new Response("1,95%\n2,60%"));
  expect(await readGoogleExcerptSource("file")).toEqual([
    { text: "1\t95%", location: "첫 번째 시트 · 1행", isTableRow: true },
    { text: "2\t60%", location: "첫 번째 시트 · 2행", isTableRow: true },
  ]);
});

it("시트 뷰어의 실제 셀에서 머리글·빈 행 다음의 발췌 범위를 검증한다", async () => {
  const csv = '모듈명,이수 조건\r\n강의,시청\r\n,\r\n퀴즈,"시험\n통과"';
  for (let i = 0; i < 2; i++) {
    upstream.mockResolvedValueOnce(Response.json(sheet)).mockResolvedValueOnce(new Response(csv));
  }
  const [match] = selectExcerpts(["퀴즈"], await readGoogleExcerptSource("file"), sheet.name);
  const preview = await readGoogleTextPreview("file");
  if (preview.kind !== "sheet") throw new Error("시트 미리보기가 필요합니다.");
  const row = preview.sectionRows[match.anchor.section];
  expect(row).toBe(3);
  expect(preview.rows[row]).toEqual(["퀴즈", "시험\n통과"]);
  expect(matchesExcerptAnchor(preview.rows[row].join("\t"), match.anchor)).toBe(true);
});

it("발췌용 원문도 읽기 전용 계정의 현재 다운로드 제한을 따른다", async () => {
  upstream.mockResolvedValueOnce(Response.json({ ...sheet, capabilities: { canDownload: false } }));
  await expect(readGoogleTextPreview("file")).rejects.toMatchObject({ status: 403 });
  expect(upstream).toHaveBeenCalledTimes(1);
});

it("발췌용 미리보기 경로는 현재 연결을 검사하고 문서의 줄바꿈을 그대로 반환한다", async () => {
  const request = new Request("http://localhost/api/files/file/preview?format=source");
  const context = { params: Promise.resolve({ id: "file" }) };
  vi.mocked(getConnection).mockResolvedValueOnce({ configured: true, connected: false });
  expect((await previewFile(request, context)).status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
  const text = "절차\r\n첫 번째 구절\r\n두 번째 구절";
  vi.mocked(getConnection).mockResolvedValueOnce({ configured: true, connected: true });
  upstream.mockResolvedValueOnce(Response.json({ ...markdown, mimeType: "application/vnd.google-apps.document" }))
    .mockResolvedValueOnce(new Response(text));
  const response = await previewFile(request, context);
  expect(response.headers.get("cache-control")).toContain("private, no-store");
  expect(await response.json()).toEqual({ kind: "doc", text });
});

it("uses a recognizable header after a preamble and ignores repeated header rows as evidence", async () => {
  upstream.mockResolvedValueOnce(Response.json(sheet)).mockResolvedValueOnce(
    new Response("12월 일정\n,\n일정,담당자\n월요일,개발팀\n일정,담당자\n수요일,디자인팀"),
  );
  expect(await readGoogleExcerptSource("file")).toEqual([
    { text: "12월 일정", location: "첫 번째 시트 · 1행", isTableRow: true },
    { text: "월요일\t개발팀", location: "첫 번째 시트 · 4행", context: "일정\t담당자", isTableRow: true },
    { text: "수요일\t디자인팀", location: "첫 번째 시트 · 6행", context: "일정\t담당자", isTableRow: true },
  ]);
});

it("reads Korean text and a page citation from the actual roadmap PDF", async () => {
  const file = await readFile(new URL("../public/samples/demo-roadmap.pdf", import.meta.url));
  upstream.mockResolvedValueOnce(Response.json({ ...markdown, mimeType: "application/pdf" }))
    .mockResolvedValueOnce(new Response(new Uint8Array(file)));
  const sections = await readGoogleExcerptSource("file");
  expect(sections[0].location).toBe("1쪽");
  expect(sections[0].text).toContain("제품 로드맵");
});

it.each([
  [{ ...markdown, capabilities: { canDownload: false } }, 403],
  [{ ...markdown, capabilities: {} }, 403],
  [{ ...markdown, driveId: "other-drive" }, 404],
  [{ ...markdown, trashed: true }, 404],
  [{ ...markdown, name: "handbook.txt" }, 404],
] as const)("enforces source scope and download permission before requesting contents", async (resource, status) => {
  upstream.mockResolvedValueOnce(Response.json(resource));
  await expect(readGoogleExcerptSource("file")).rejects.toMatchObject({ status });
  expect(upstream).toHaveBeenCalledTimes(1);
});

it("enforces the byte limit even without a Content-Length header", async () => {
  upstream.mockResolvedValueOnce(Response.json(markdown))
    .mockResolvedValueOnce(new Response(new Uint8Array(2 * 1024 * 1024 + 1)));
  await expect(readGoogleExcerptSource("file")).rejects.toMatchObject({ status: 413 });
});

it("treats an interrupted Google response as an upstream failure", async () => {
  const body = new ReadableStream({ start(controller) { controller.error(new Error("connection lost")); } });
  upstream.mockResolvedValueOnce(Response.json(markdown)).mockResolvedValueOnce(new Response(body));
  await expect(readGoogleExcerptSource("file")).rejects.toMatchObject({ status: 502 });
});

it("skips uploads which cannot be decoded as text", async () => {
  upstream.mockResolvedValueOnce(Response.json(markdown)).mockResolvedValueOnce(new Response(Uint8Array.of(255)));
  await expect(readGoogleExcerptSource("file")).rejects.toMatchObject({ status: 422 });
});

it("drops unreadable PDF bytes instead of displaying binary data", async () => {
  upstream.mockResolvedValueOnce(Response.json({ ...markdown, mimeType: "application/pdf" }))
    .mockResolvedValueOnce(new Response("damaged PDF"));
  await expect(readGoogleExcerptSource("file")).rejects.toMatchObject({ status: 422 });
});
