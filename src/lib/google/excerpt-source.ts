import { parse } from "csv-parse/sync";
import { HttpError } from "@/lib/errors";
import type { SourceSection } from "@/lib/excerpts";
import { maxPdfBytes, readPdfExcerptSource } from "@/lib/pdf-excerpt-source";
import type { TextPreview } from "@/lib/text-preview";
import type { FileKind } from "@/lib/types";
import { getFileResource, googleFetch } from "./drive";

const maxTextBytes = 2 * 1024 * 1024;
const maxSheetRows = 10_000;

/**
 * Content-Length가 생략된 응답도 내려받은 바이트 수를 확인하며 읽는다.
 * @example const bytes = await readBoundedBody(response, maxTextBytes);
 */
const readBoundedBody = async (response: Response, limit: number): Promise<Uint8Array> => {
  const sizeError = () => new HttpError(413, "파일이 발췌할 수 있는 크기를 초과합니다.");
  if (Number(response.headers.get("Content-Length")) > limit) {
    await response.body?.cancel();
    throw sizeError();
  }
  if (!response.body) throw new HttpError(502, "Google에서 파일 내용을 받지 못했습니다.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel();
        throw sizeError();
      }
      chunks.push(value);
    }
    return Buffer.concat(chunks, total);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(502, "Google에서 파일 내용을 끝까지 받지 못했습니다.");
  } finally {
    reader.releaseLock();
  }
};

/**
 * 시트의 원래 셀을 보존하고 검색에서 사용하는 섹션과 화면의 행 번호를 대응시킨다.
 * @example const sheet = readSheet("일정,담당자\n화요일,제품팀");
 */
const readSheet = (text: string): Extract<TextPreview, { kind: "sheet" }> => {
  let rows: string[][];
  try {
    rows = parse(text, { relax_column_count: true, to: maxSheetRows + 1 });
  } catch {
    throw new HttpError(422, "스프레드시트의 행을 읽을 수 없습니다.");
  }
  if (rows.length > maxSheetRows) throw new HttpError(413, "시트가 발췌할 수 있는 행 수를 초과합니다.");
  // CSV에는 헤더 표시가 없다. 첫 다중 셀 행의 값이 모두 열 이름이면 실제 데이터 행의 맥락으로 쓴다.
  const headerIndex = rows.findIndex(cells => cells.filter(cell => cell.trim()).length >= 2);
  const labels = rows[headerIndex]?.map(cell => cell.trim()).filter(Boolean) ?? [];
  const columnLabel = /^(?:이름|항목|담당|담당자|구분|상태|내용|설명|일정|과정|모듈|유형|비고|분류|ID|name|status|date|description|[가-힣\s]{1,15}(?:번호|여부|조건|일자|방식|담당자|이름|명))$/iu;
  const header = labels.length && labels.every(cell => columnLabel.test(cell)) ? rows[headerIndex].join("\t") : "";
  const sectionRows = rows.flatMap((cells, index) => {
    const text = cells.join("\t");
    return text.trim() && text !== header ? [index] : [];
  });
  return { kind: "sheet", rows, sectionRows, headerIndex: header ? headerIndex : -1 };
};

/**
 * 발췌 검색과 위치 미리보기에서 동일한 드라이브·형식·다운로드 권한 검사를 사용한다.
 * @example const file = await checkedFile(id);
 */
const checkedFile = async (id: string) => {
  const file = await getFileResource(id);
  if (!file.capabilities?.canDownload)
    throw new HttpError(403, "이 문서는 다운로드 또는 내보내기가 제한되어 있습니다.");
  return file;
};

/**
 * Drive에서 파일 형식에 맞는 원본 또는 내보내기 결과를 크기 한도 안에서 읽는다.
 * @example const bytes = await readSourceBytes(file.id, file.kind);
 */
const readSourceBytes = async (id: string, kind: FileKind) => {
  const exportType = kind === "sheet" ? "text/csv" : kind === "doc" ? "text/plain" : undefined;
  const url = new URL("https://www.googleapis.com/drive/v3/files/" + id + (exportType ? "/export" : ""));
  url.search = new URLSearchParams(exportType
    ? { mimeType: exportType }
    : { alt: "media", supportsAllDrives: "true" }).toString();
  const response = await googleFetch(url);
  return readBoundedBody(response, kind === "pdf" ? maxPdfBytes : maxTextBytes);
};

/**
 * 원문 좌표가 바뀌지 않도록 디코딩되지 않는 바이트는 오류로 처리한다.
 * @example const text = decodeSource(bytes);
 */
const decodeSource = (bytes: Uint8Array) => {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new HttpError(422, "파일 내용을 UTF-8 텍스트로 읽을 수 없습니다.");
  }
};

/**
 * 발췌한 Google 문단이나 시트 행을 뷰어에서 같은 좌표로 표시할 수 있도록 원문을 제공한다.
 * @example const preview = await readGoogleTextPreview(id);
 */
export const readGoogleTextPreview = async (id: string): Promise<TextPreview> => {
  const { kind } = await checkedFile(id);
  if (kind !== "doc" && kind !== "sheet") throw new HttpError(415, "이 파일은 기본 미리보기에서 열 수 있습니다.");
  const text = decodeSource(await readSourceBytes(id, kind));
  return kind === "sheet" ? readSheet(text) : { kind, text };
};

/**
 * 현재 사용자가 지정 드라이브에서 다운로드할 수 있는 파일의 원문과 위치를 반환한다.
 * @example const sections = await readGoogleExcerptSource(file.id);
 */
export const readGoogleExcerptSource = async (id: string): Promise<SourceSection[]> => {
  const { kind } = await checkedFile(id);
  const bytes = await readSourceBytes(id, kind);
  if (kind === "pdf") return readPdfExcerptSource(bytes);
  const text = decodeSource(bytes);
  if (kind === "sheet") {
    const { rows, sectionRows, headerIndex } = readSheet(text);
    const header = rows[headerIndex]?.join("\t");
    return sectionRows.map(index => ({
      text: rows[index].join("\t"), location: `첫 번째 시트 · ${index + 1}행`, isTableRow: true,
      ...(header && index > headerIndex && { context: header }),
    }));
  }
  return text.trim() ? [{ text }] : [];
};
