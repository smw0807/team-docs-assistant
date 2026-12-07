import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { getGoogleFile, googlePreview, listGoogleFiles } from "@/lib/google/drive";
import { saveGoogleDocument } from "@/lib/google/documents";
import { parseSearch } from "@/lib/search";

vi.mock("@/lib/google/session", () => ({
  accessToken: async () => "test-token",
  configuredDriveId: () => "team-drive",
}));

const upstream = vi.fn<typeof fetch>();
const sheetMime = "application/vnd.google-apps.spreadsheet";
function resource(id: string, mimeType: string, name: string) {
  return {
    id, name, mimeType, driveId: "team-drive", modifiedTime: "2026-01-01T00:00:00Z",
    capabilities: { canEdit: true, canDownload: true },
  };
}
const sheet = resource("sheet", sheetMime, "팀 현황 표");
const markdown = resource("md", "text/markdown", "learning-course-modules.md");

beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => vi.unstubAllGlobals());

it.each(["스프레드시트 찾아줘", "Google Sheets", "시트만 보여줘"])("recognizes sheet filter %s", query => {
  expect(parseSearch(query)).toMatchObject({ kind: "sheet", terms: [] });
});
it.each(["MD파일 보여줘", "마크다운 문서", "Markdown"])("recognizes Markdown filter %s", query => {
  expect(parseSearch(query)).toMatchObject({ kind: "markdown", terms: [] });
});
it.each(["learning-course-modules.md", "learning-flow-handover.md"])("searches the intact filename %s", async name => {
  upstream.mockResolvedValueOnce(Response.json({ files: [{ ...markdown, name }] }));
  const { files } = await listGoogleFiles(name + " 찾아줘");
  expect(files[0]).toMatchObject({ name, kind: "markdown", canEdit: false });
  const params = new URL(String(upstream.mock.calls[0][0])).searchParams;
  expect(params.get("q")).toContain("name contains '" + name + "'");
  expect(params.get("q")).toContain("mimeType = 'text/markdown'");
  expect(params.has("orderBy")).toBe(false);
});
it("includes native Sheets in listing and can match a complete Korean title independently of indexing", async () => {
  upstream.mockResolvedValueOnce(Response.json({ files: [sheet] }));
  const { files } = await listGoogleFiles(sheet.name);
  expect(files[0]).toMatchObject({ name: sheet.name, kind: "sheet", canEdit: false });
  const params = new URL(String(upstream.mock.calls[0][0])).searchParams;
  expect(params.get("q")).toContain("mimeType = '" + sheetMime + "'");
  expect(params.get("q")).toContain("name contains '" + sheet.name + "'");
});
it("skips non-Markdown text uploads and follows the next page to find generic MIME Markdown files", async () => {
  upstream.mockResolvedValueOnce(Response.json({ files: [resource("txt", "text/plain", "notes.txt")], nextPageToken: "cursor" }));
  upstream.mockResolvedValueOnce(Response.json({ files: [
    resource("md1", "text/plain", "NOTES.MD"), resource("md2", "application/octet-stream", "notes.markdown"),
    resource("bin", "application/octet-stream", "picture.bin"),
  ], nextPageToken: "later" }));
  const page = await listGoogleFiles("마크다운");
  expect(page.files.map(file => [file.id, file.kind])).toEqual([["md1", "markdown"], ["md2", "markdown"]]);
  expect(new URL(String(upstream.mock.calls[1][0])).searchParams.get("pageToken")).toBe("cursor");
  expect(page.nextPageToken).toBe("later");
});
it("exports a spreadsheet via Drive without a Sheets API permission", async () => {
  upstream.mockResolvedValueOnce(Response.json(sheet));
  upstream.mockResolvedValueOnce(new Response("%PDF"));
  const preview = await googlePreview(sheet.id);
  const url = new URL(String(upstream.mock.calls[1][0]));
  expect(url.pathname).toBe("/drive/v3/files/sheet/export");
  expect(url.searchParams.get("mimeType")).toBe("application/pdf");
  expect(preview.headers.get("Content-Type")).toBe("application/pdf");
  expect(await preview.text()).toBe("%PDF");
});
it("serves Markdown bytes as non-HTML, private UTF-8 text", async () => {
  const bytes = "# 한국어\n\n<script>untrusted</script>";
  upstream.mockResolvedValueOnce(Response.json(markdown));
  upstream.mockResolvedValueOnce(new Response(bytes));
  const preview = await googlePreview(markdown.id);
  const url = new URL(String(upstream.mock.calls[1][0]));
  expect(url.pathname).toBe("/drive/v3/files/md");
  expect(url.searchParams.get("alt")).toBe("media");
  expect(preview.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
  expect(preview.headers.get("Cache-Control")).toContain("no-store");
  expect(preview.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(await preview.text()).toBe(bytes);
});
it.each([sheet, markdown])("preserves download restrictions and blocks Docs writes for $id", async file => {
  upstream.mockResolvedValueOnce(Response.json({ ...file, capabilities: { canDownload: false } }));
  await expect(googlePreview(file.id)).rejects.toMatchObject({ status: 403 });
  upstream.mockResolvedValueOnce(Response.json(file));
  await expect(saveGoogleDocument(file.id, "v1", [])).rejects.toMatchObject({ status: 400 });
  expect(upstream).toHaveBeenCalledTimes(2);
});
it.each([
  { ...markdown, driveId: "outside" }, { ...sheet, trashed: true }, resource("txt", "text/plain", "instructions.txt"),
])("rejects direct access to a disallowed file", async file => {
  upstream.mockResolvedValueOnce(Response.json(file));
  await expect(getGoogleFile(file.id)).rejects.toMatchObject({ status: 404 });
});
