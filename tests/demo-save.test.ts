import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET, PATCH } from "@/app/api/files/[id]/content/route";
import { readSampleExcerptSource } from "@/lib/demo";
import { getConnection, saveGoogleDocument } from "@/lib/google";
import type { EditableDocument } from "@/lib/types";

let cookie: string | undefined;
const sessions = new Set<string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => cookie ? { value: cookie } : undefined,
    set: (_key: string, value: string) => { cookie = value; sessions.add(value); },
  }),
}));
vi.mock("@/lib/google", () => ({
  getConnection: vi.fn(), saveGoogleDocument: vi.fn(), readGoogleDocument: vi.fn(),
}));

const local = "http://localhost:4318";
const canonical = "https://folio.example";
const id = "demo-brand";
const url = local + "/api/files/" + id + "/content";
const context = { params: Promise.resolve({ id }) };
async function read(): Promise<EditableDocument> {
  const response = await GET(new Request(url), context);
  expect(response.status).toBe(200);
  return response.json();
}
function save(origin: string, revision: string, text: string) {
  return PATCH(new Request(url, {
    method: "PATCH",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ revision, edits: [{ key: "0", text }] }),
  }), context);
}

beforeEach(() => {
  vi.stubEnv("APP_URL", canonical);
  vi.mocked(getConnection).mockResolvedValue({ configured: true, connected: false });
});
afterEach(async () => {
  for (const session of sessions) {
    await rm(join(tmpdir(), "team-docs-assistant-demo-v1", session), { force: true, recursive: true });
  }
  sessions.clear();
  cookie = undefined;
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("saves once per revision on the demo origin and isolates the saved text by browser", async () => {
  const initial = await read();
  expect((await save(canonical, initial.revision, "다른 출처")).status).toBe(403);
  const writes = await Promise.all(["첫 번째 수정", "두 번째 수정"].map(text => save(local, initial.revision, text)));
  expect(writes.map(response => response.status).sort()).toEqual([200, 409]);
  const saved = await read();
  expect(saved.revision).not.toBe(initial.revision);
  expect(["첫 번째 수정", "두 번째 수정"]).toContain(saved.paragraphs[0].text);
  expect(saved.paragraphs.slice(1)).toEqual(initial.paragraphs.slice(1));
  expect((await readSampleExcerptSource(id))[0].text).toBe(saved.paragraphs[0].text);
  cookie = undefined;
  expect(await read()).toEqual(initial);
  expect((await readSampleExcerptSource(id))[0].text).toBe(initial.paragraphs[0].text);
  expect(saveGoogleDocument).not.toHaveBeenCalled();
});

it("uses the canonical origin for a connected Google save", async () => {
  vi.mocked(getConnection).mockResolvedValue({ configured: true, connected: true });
  vi.mocked(saveGoogleDocument).mockResolvedValue({ revision: "next", paragraphs: [] });
  expect((await save(local, "current", "변경")).status).toBe(403);
  expect(saveGoogleDocument).not.toHaveBeenCalled();
  expect((await save(canonical, "current", "변경")).status).toBe(200);
  expect(saveGoogleDocument).toHaveBeenCalledWith(id, "current", [{ key: "0", text: "변경" }]);
});
