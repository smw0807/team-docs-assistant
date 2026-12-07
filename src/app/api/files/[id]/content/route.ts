import { readSample, saveSample } from "@/lib/demo";
import { apiError, HttpError, privateJson } from "@/lib/errors";
import { getConnection, readGoogleDocument, saveGoogleDocument } from "@/lib/google";
import type { ParagraphEdit } from "@/lib/types";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };
const maxEditBytes = 1024 * 1024;

export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const { connected } = await getConnection();
    return privateJson(connected ? await readGoogleDocument(id) : await readSample(id));
  } catch (error) {
    return apiError(error);
  }
}

async function readEditBody(request: Request, expectedOrigin: string): Promise<{ revision: string; edits: ParagraphEdit[] }> {
  if (request.headers.get("origin") !== expectedOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new HttpError(403, "현재 사이트에서 작성한 수정 요청만 저장할 수 있습니다.");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new HttpError(415, "JSON 형식으로 요청해 주세요.");
  }
  const tooLarge = () => new HttpError(413, "한 번에 저장할 수 있는 수정 용량을 초과했습니다.");
  if (Number(request.headers.get("content-length")) > maxEditBytes) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "수정 내용을 입력해 주세요.");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > maxEditBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "수정 요청을 읽을 수 없습니다.");
  }
  const invalid = () => new HttpError(400, "문서 버전과 수정할 문단을 확인해 주세요.");
  if (!payload || typeof payload !== "object" || !("revision" in payload) || !("edits" in payload)) throw invalid();
  const { revision, edits } = payload;
  if (typeof revision !== "string" || !revision || revision.length > 1024
    || !Array.isArray(edits) || edits.length === 0 || edits.length > 500) throw invalid();
  const keys = new Set<string>();
  for (const entry of edits) {
    if (!entry || typeof entry.key !== "string" || !entry.key || entry.key.length > 1024
      || typeof entry.text !== "string" || keys.has(entry.key)) throw invalid();
    keys.add(entry.key);
  }
  return { revision, edits };
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    const { connected } = await getConnection();
    const expectedOrigin = new URL((connected && process.env.APP_URL) || request.url).origin;
    const { revision, edits } = await readEditBody(request, expectedOrigin);
    const { id } = await params;
    const result = connected
      ? await saveGoogleDocument(id, revision, edits)
      : await saveSample(id, revision, edits);
    return privateJson(result);
  } catch (error) {
    return apiError(error);
  }
}
