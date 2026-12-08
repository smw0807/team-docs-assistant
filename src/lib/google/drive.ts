import { HttpError, privateHeaders } from "@/lib/errors";
import { parseSearch } from "@/lib/search";
import type { DriveFile, FileKind } from "@/lib/types";
import { accessToken, configuredDriveId } from "./session";

const DRIVE_FILES = "https://www.googleapis.com/drive/v3/files";
const PDF = "application/pdf";
const genericMarkdownTypes = ["text/plain", "application/octet-stream"];
const mimeTypesByKind: Record<FileKind, string[]> = {
  doc: ["application/vnd.google-apps.document"],
  pdf: [PDF],
  sheet: ["application/vnd.google-apps.spreadsheet"],
  markdown: ["text/markdown", "text/x-markdown", ...genericMarkdownTypes],
};
const fileKinds = Object.keys(mimeTypesByKind) as FileKind[];
const FIELDS = "id,name,mimeType,driveId,trashed,modifiedTime,webViewLink,lastModifyingUser(displayName),capabilities(canEdit,canModifyContent,canDownload)";

interface FileResource {
  id: string;
  name: string;
  mimeType: string;
  driveId?: string;
  trashed?: boolean;
  modifiedTime: string;
  webViewLink?: string;
  lastModifyingUser?: { displayName?: string };
  capabilities?: { canEdit?: boolean; canModifyContent?: boolean; canDownload?: boolean };
}

export async function googleFetch(url: URL, init?: RequestInit) {
  const token = await accessToken();
  let response: Response;
  try {
    const headers = new Headers(init?.headers);
    headers.set("Authorization", "Bearer " + token);
    response = await fetch(url, { ...init, headers, cache: "no-store", signal: AbortSignal.timeout(30000) });
  } catch {
    throw new HttpError(502, "Google API에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => ({})) as {
    error?: { message?: string; errors?: { reason?: string }[] };
  };
  const reasons = body.error?.errors?.map(error => error.reason);
  if (response.status === 429 || reasons?.some(reason => reason?.toLowerCase().includes("ratelimit"))) {
    throw new HttpError(429, "Google API 요청이 많습니다. 잠시 후 다시 시도해 주세요.");
  }
  if (response.status === 400 && /revision/i.test(body.error?.message ?? "") && url.pathname.endsWith(":batchUpdate")) {
    throw new HttpError(409, "문서가 변경되었습니다. 최신 버전을 확인해 주세요.");
  }
  switch (response.status) {
    case 400: throw new HttpError(400, "Google이 요청을 처리할 수 없습니다. 입력 내용을 확인해 주세요.");
    case 401: throw new HttpError(401, "Google 인증이 만료되었습니다. 계정을 다시 연결해 주세요.");
    case 403: throw new HttpError(403, "Google 접근 권한 또는 드라이브 정책을 확인해 주세요.");
    case 404: throw new HttpError(404, "공유 드라이브에서 파일을 찾을 수 없습니다.");
    case 409: case 412: throw new HttpError(409, "문서가 변경되었습니다. 최신 버전을 확인해 주세요.");
    default: throw new HttpError(502, "Google API 응답에 문제가 있습니다. 잠시 후 다시 시도해 주세요.");
  }
}

function toFile(raw: FileResource & { kind: FileKind }): DriveFile {
  return {
    id: raw.id, name: raw.name, modifiedTime: raw.modifiedTime, kind: raw.kind,
    canEdit: raw.kind === "doc" && Boolean(raw.capabilities?.canEdit) && raw.capabilities?.canModifyContent !== false,
    webViewLink: raw.webViewLink, lastModifiedBy: raw.lastModifyingUser?.displayName,
  };
}

function supportedFile(raw: FileResource) {
  if (raw.driveId !== configuredDriveId() || raw.trashed) return;
  const kind = fileKinds.find(key => mimeTypesByKind[key].includes(raw.mimeType));
  if (!kind) return;
  // Drive has no filename-suffix query operator. Some uploads use a generic MIME type.
  if (genericMarkdownTypes.includes(raw.mimeType) && !/\.(?:md|markdown)$/i.test(raw.name)) return;
  return { ...raw, kind };
}

export async function getFileResource(id: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw new HttpError(404, "파일을 찾을 수 없습니다.");
  const url = new URL(DRIVE_FILES + "/" + id);
  url.search = new URLSearchParams({ fields: FIELDS, supportsAllDrives: "true" }).toString();
  const raw = await (await googleFetch(url)).json() as FileResource;
  const file = supportedFile(raw);
  if (!file) throw new HttpError(404, "공유 드라이브에서 파일을 찾을 수 없습니다.");
  return file;
}

export async function getGoogleFile(id: string) {
  return toFile(await getFileResource(id));
}

function literal(value: string) {
  return "'" + value.replaceAll("\\", "\\\\").replaceAll("'", "\\'") + "'";
}

type DrivePage = { files: DriveFile[]; nextPageToken?: string };
type ParsedSearch = ReturnType<typeof parseSearch>;

/**
 * 같은 형식·기간 필터를 적용하고 파일 검색과 발췌 후보 검색에 맞는 Drive 쿼리를 만든다.
 * @example const params = fileListParams(parseSearch("온보딩 PDF"), "all");
 */
const fileListParams = ({ terms, kind, after, before }: ParsedSearch, match: "all" | "any") => {
  const mimeTypes = kind ? mimeTypesByKind[kind] : Object.values(mimeTypesByKind).flat();
  const format = "(" + mimeTypes.map(type => "mimeType = " + literal(type)).join(" or ") + ")";
  const conditions = ["trashed = false", format];
  const matches = terms.map(term => {
    const word = literal(term);
    return "(name contains " + word + " or fullText contains " + word + ")";
  });
  // 완전한 파일명 검색은 유지하고 내용 질문에서는 일부 단어만 색인된 파일도 후보로 삼는다.
  if (terms.length > 1) conditions.push("(name contains " + literal(terms.join(" ")) + " or (" + matches.join(match === "all" ? " and " : " or ") + "))");
  else if (matches.length) conditions.push(matches[0]);
  if (after) conditions.push("modifiedTime >= " + literal(after));
  if (before) conditions.push("modifiedTime < " + literal(before));
  const params = new URLSearchParams({
    driveId: configuredDriveId(), corpora: "drive", includeItemsFromAllDrives: "true", supportsAllDrives: "true",
    spaces: "drive", fields: "nextPageToken,files(" + FIELDS + ")", q: conditions.join(" and "), pageSize: "30",
  });
  // 본문 검색 순위는 Drive가 결정하므로 키워드가 없는 목록만 수정 시각으로 정렬한다.
  if (terms.length === 0) params.set("orderBy", "modifiedTime desc");
  return params;
};

/**
 * Drive 목록 한 페이지에서 현재 드라이브에 속한 지원 파일만 추린다.
 * @example const page = await readFilePage(params, nextPageToken);
 */
const readFilePage = async (params: URLSearchParams, token?: string): Promise<DrivePage> => {
  const url = new URL(DRIVE_FILES);
  url.search = params.toString();
  if (token) url.searchParams.set("pageToken", token);
  const page = await (await googleFetch(url)).json() as { files?: FileResource[]; nextPageToken?: string };
  const files: DriveFile[] = [];
  for (const raw of page.files ?? []) {
    const file = supportedFile(raw);
    if (file) files.push(toFile(file));
  }
  return { files, nextPageToken: page.nextPageToken };
};

/**
 * 일반 파일 검색에서 지원하지 않는 파일만 담긴 페이지를 건너뛴다.
 * @example const page = await listGoogleFiles("온보딩 문서 찾아줘");
 */
export const listGoogleFiles = async (query: string, pageToken?: string): Promise<DrivePage> => {
  const params = fileListParams(parseSearch(query), "all");
  let cursor = pageToken;
  do {
    const page = await readFilePage(params, cursor);
    if (page.files.length) return page;
    cursor = page.nextPageToken;
  } while (cursor);
  return { files: [] };
};

/**
 * Drive가 찾은 관련 파일을 먼저 선택하고, 남은 자리에는 같은 필터의 최근 파일을 담는다.
 * @example const candidates = await listGoogleExcerptCandidates(parseSearch("모듈 이수 조건을 알려줘"));
 */
export const listGoogleExcerptCandidates = async (search: ParsedSearch) => {
  const limit = 12;
  const files = new Map<string, DriveFile>();
  let cursor: string | undefined;
  for (const filters of [search, { ...search, terms: [] }]) {
    const params = fileListParams(filters, "any");
    cursor = undefined;
    // 일반 텍스트 MIME을 쓰는 비대상 파일이 많아도 질문 하나가 전체 드라이브를 순회하지 않게 한다.
    for (let pageNumber = 0; pageNumber < 3; pageNumber++) {
      const page = await readFilePage(params, cursor);
      for (const file of page.files) {
        if (!files.has(file.id) && files.size === limit) return { files: [...files.values()], partial: true };
        files.set(file.id, file);
      }
      cursor = page.nextPageToken;
      if (!cursor) break;
    }
  }
  return { files: [...files.values()], partial: Boolean(cursor) };
};

export async function googlePreview(id: string) {
  const file = await getFileResource(id);
  if (!file.capabilities?.canDownload) throw new HttpError(403, "이 문서는 내보내기가 제한되어 있습니다. Google Drive에서 열어 주세요.");
  const needsExport = file.kind === "doc" || file.kind === "sheet";
  const url = new URL(DRIVE_FILES + "/" + file.id + (needsExport ? "/export" : ""));
  url.search = new URLSearchParams(needsExport ? { mimeType: PDF } : { alt: "media", supportsAllDrives: "true" }).toString();
  const response = await googleFetch(url);
  return new Response(response.body, { headers: {
    ...privateHeaders, "Content-Type": file.kind === "markdown" ? "text/plain; charset=utf-8" : PDF,
    "Content-Disposition": "inline", "X-Frame-Options": "SAMEORIGIN",
  } });
}
