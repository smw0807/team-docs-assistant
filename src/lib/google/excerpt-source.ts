import { parse } from "csv-parse/sync";
import { HttpError } from "@/lib/errors";
import type { SourceSection } from "@/lib/excerpts";
import { maxPdfBytes, readPdfExcerptSource } from "@/lib/pdf-excerpt-source";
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
 * Drive에서 CSV로 내보낸 첫 시트의 빈 행과 여러 줄 셀을 고려해 실제 행 번호를 붙인다.
 * @example const sections = readSheetRows("일정,담당자\n화요일,제품팀");
 */
const readSheetRows = (text: string): SourceSection[] => {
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
  return rows.flatMap((cells, index) => {
    const text = cells.join("\t");
    if (!text.trim() || (header && text === header)) return [];
    return [{
      text, location: `첫 번째 시트 · ${index + 1}행`, isTableRow: true,
      ...(header && index > headerIndex && { context: header }),
    }];
  });
};

/**
 * 현재 사용자가 지정 드라이브에서 다운로드할 수 있는 파일의 원문과 위치를 반환한다.
 * @example const sections = await readGoogleExcerptSource(file.id);
 */
export const readGoogleExcerptSource = async (id: string): Promise<SourceSection[]> => {
  const file = await getFileResource(id);
  if (!file.capabilities?.canDownload)
    throw new HttpError(403, "이 문서는 다운로드 또는 내보내기가 제한되어 있습니다.");
  const exportType = file.kind === "sheet" ? "text/csv" : file.kind === "doc" ? "text/plain" : undefined;
  const url = new URL("https://www.googleapis.com/drive/v3/files/" + id + (exportType ? "/export" : ""));
  url.search = new URLSearchParams(exportType
    ? { mimeType: exportType }
    : { alt: "media", supportsAllDrives: "true" }).toString();
  const response = await googleFetch(url);
  const bytes = await readBoundedBody(response, file.kind === "pdf" ? maxPdfBytes : maxTextBytes);
  if (file.kind === "pdf") return readPdfExcerptSource(bytes);
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new HttpError(422, "파일 내용을 UTF-8 텍스트로 읽을 수 없습니다.");
  }
  if (file.kind === "sheet") return readSheetRows(text);
  return text.trim() ? [{ text }] : [];
};
