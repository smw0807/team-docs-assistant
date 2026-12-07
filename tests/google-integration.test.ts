import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readGoogleDocument, saveGoogleDocument } from "@/lib/google/documents";
import { googlePreview, listGoogleFiles } from "@/lib/google/drive";

vi.mock("@/lib/google/session", () => ({
  accessToken: async () => "test-access-token",
  configuredDriveId: () => "team-drive",
}));

const upstream = vi.fn<(url: URL, init?: RequestInit) => Promise<Response>>();
const file = {
  id: "notes", name: "팀 회의록", mimeType: "application/vnd.google-apps.document",
  driveId: "team-drive", modifiedTime: "2026-01-01T00:00:00Z",
  capabilities: { canEdit: true, canModifyContent: true, canDownload: true },
};

beforeEach(() => {
  upstream.mockReset();
  vi.stubGlobal("fetch", upstream);
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  { query: "온보딩 문서 찾아줘", fullText: true },
  { query: "지난주에 수정한 온보딩 PDF 찾아줘", fullText: true },
  { query: "", fullText: false },
  { query: "이번 주 PDF만", fullText: false },
])("uses Drive-compatible ordering for '$query'", async ({ query, fullText }) => {
  upstream.mockResolvedValueOnce(Response.json({
    files: [file, { ...file, id: "elsewhere", driveId: "another-drive" }],
    nextPageToken: "next",
  }));
  const result = await listGoogleFiles(query, "previous");
  const params = upstream.mock.calls[0][0].searchParams;
  expect(params.get("corpora")).toBe("drive");
  expect(params.get("driveId")).toBe("team-drive");
  expect(params.get("pageToken")).toBe("previous");
  expect(params.get("q")?.includes("fullText contains")).toBe(fullText);
  expect(params.get("orderBy")).toBe(fullText ? null : "modifiedTime desc");
  expect(result.files.map(({ id }) => id)).toEqual(["notes"]);
  expect(result.nextPageToken).toBe("next");
});

it.each([
  { operation: "preview", run: () => googlePreview(file.id) },
  { operation: "edit", run: () => saveGoogleDocument(file.id, "v1", []) },
])("checks drive membership before $operation, even with a known ID", async ({ run }) => {
  upstream.mockResolvedValueOnce(Response.json({ ...file, driveId: "another-drive" }));
  await expect(run()).rejects.toMatchObject({ status: 404 });
  expect(upstream).toHaveBeenCalledTimes(1);
  expect(upstream.mock.calls[0][0].pathname).toBe("/drive/v3/files/notes");
});

function serveDocument() {
  let revision = "v1";
  let text = "팀 🍎 회의";
  const writes: RequestInit[] = [];
  upstream.mockImplementation(async (url, init = {}) => {
    if (url.pathname === "/drive/v3/files/notes") return Response.json(file);
    if (url.pathname === "/v1/documents/notes:batchUpdate" && init.method === "POST") {
      writes.push(init);
      text = "팀 🍊 회의";
      revision = "v2";
      return Response.json({});
    }
    if (url.pathname !== "/v1/documents/notes") throw new Error("Unexpected Google endpoint");
    const endIndex = 1 + text.length + 1;
    const content = [
      { startIndex: 1, endIndex, paragraph: { elements: [{ textRun: { content: text + "\n", textStyle: { bold: true } } }] } },
      { startIndex: endIndex, endIndex: endIndex + 3, table: {} },
    ];
    return Response.json({ revisionId: revision, tabs: [{ tabProperties: { tabId: "t.0" }, documentTab: { body: { content } } }] });
  });
  return writes;
}

it("replaces the changed emoji using UTF-16 indexes and the revision the editor opened", async () => {
  const writes = serveDocument();
  const before = await readGoogleDocument(file.id);
  const after = await saveGoogleDocument(file.id, before.revision, [{ key: before.paragraphs[0].key, text: "팀 🍊 회의" }]);

  expect(writes).toHaveLength(1);
  const range = { tabId: "t.0", startIndex: 3, endIndex: 5 };
  expect(JSON.parse(String(writes[0].body))).toEqual({
    writeControl: { requiredRevisionId: "v1" },
    requests: [
      { deleteContentRange: { range } },
      { insertText: { location: { tabId: "t.0", index: 3 }, text: "🍊" } },
      { updateTextStyle: { range, textStyle: { bold: true }, fields: "*" } },
    ],
  });
  expect(after.revision).toBe("v2");
  expect(after.paragraphs[0].text).toBe("팀 🍊 회의");
});

it("sends no write when the revision is stale or a protected table is targeted", async () => {
  const writes = serveDocument();
  const { revision, paragraphs: [paragraph, table] } = await readGoogleDocument(file.id);
  expect(table.editable).toBe(false);
  await expect(saveGoogleDocument(file.id, "old", [{ key: paragraph.key, text: "새 내용" }])).rejects.toMatchObject({ status: 409 });
  await expect(saveGoogleDocument(file.id, revision, [{ key: table.key, text: "새 내용" }])).rejects.toMatchObject({ status: 400 });
  expect(writes).toHaveLength(0);
});
