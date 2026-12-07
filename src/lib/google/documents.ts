import { HttpError } from "@/lib/errors";
import type { EditableDocument } from "@/lib/types";
import { getGoogleFile, googleFetch } from "./drive";

type TextStyle = Record<string, unknown>;

interface TextRun {
  content?: string;
  textStyle?: TextStyle;
  suggestedInsertionIds?: string[];
  suggestedDeletionIds?: string[];
  suggestedTextStyleChanges?: Record<string, unknown>;
}

interface Paragraph {
  elements?: { textRun?: TextRun; startIndex?: number; endIndex?: number }[];
  paragraphStyle?: { namedStyleType?: string };
  suggestedParagraphStyleChanges?: Record<string, unknown>;
  suggestedBulletChanges?: Record<string, unknown>;
}

interface Block {
  startIndex?: number;
  endIndex?: number;
  paragraph?: Paragraph;
  table?: unknown;
  tableOfContents?: unknown;
}

interface Tab {
  tabProperties?: { tabId?: string; title?: string };
  documentTab?: { body?: { content?: Block[] } };
  childTabs?: Tab[];
}

interface DocumentResource {
  revisionId?: string;
  tabs?: Tab[];
}

interface Row {
  key: string;
  text: string;
  editable: boolean;
  tabId: string;
  start: number;
  style?: TextStyle;
  heading?: boolean;
}

interface Snapshot {
  revision: string;
  rows: Row[];
}

const DOCUMENTS = "https://docs.googleapis.com/v1/documents/";
const conflict = () => new HttpError(409, "다른 팀원이 문서를 변경했습니다. 최신 버전을 확인해 주세요.");

function tabList(tabs: Tab[]): Tab[] {
  return tabs.flatMap(tab => [tab, ...tabList(tab.childTabs ?? [])]);
}

function readParagraph(block: Block, tabId: string, canEdit: boolean): Row {
  const para = block.paragraph!;
  const elements = para.elements ?? [];
  const text = elements.map(element => element.textRun?.content ?? "〔삽입된 개체〕").join("");
  // A trailing paragraph terminator can have its own text style.
  const nonempty = elements.flatMap((element, index) => {
    const run = element.textRun;
    if (!run || (index === elements.length - 1 && run.content === "\n")) return [];
    return [run];
  });
  const style = nonempty[0]?.textStyle ?? elements[0]?.textRun?.textStyle ?? {};
  const uniformStyle = nonempty.every(run => JSON.stringify(run.textStyle ?? {}) === JSON.stringify(style));
  const ordinaryText = elements.every(element => {
    const run = element.textRun;
    return run && typeof run.content === "string" && !run.suggestedInsertionIds?.length &&
      !run.suggestedDeletionIds?.length && !Object.keys(run.suggestedTextStyleChanges ?? {}).length;
  });
  const start = block.startIndex ?? elements[0]?.startIndex ?? 1;
  const fullRange = block.endIndex === start + text.length && text.endsWith("\n");
  return {
    key: tabId + "/p/" + start, tabId, start, text: text.replace(/\n$/, ""), style,
    heading: /^(?:TITLE|SUBTITLE|HEADING_[1-6])$/.test(para.paragraphStyle?.namedStyleType ?? ""),
    editable: canEdit && ordinaryText && fullRange && uniformStyle && !style.link &&
      !Object.keys(para.suggestedParagraphStyleChanges ?? {}).length && !Object.keys(para.suggestedBulletChanges ?? {}).length,
  };
}

async function snapshot(id: string, forWrite = false): Promise<Snapshot> {
  const file = await getGoogleFile(id);
  if (file.kind !== "doc") throw new HttpError(400, "Google Docs 문서만 편집할 수 있습니다.");
  if (!file.canEdit) throw new HttpError(403, "이 문서의 편집 권한이 필요합니다.");
  const url = new URL(DOCUMENTS + id);
  url.search = new URLSearchParams({ includeTabsContent: "true", suggestionsViewMode: "SUGGESTIONS_INLINE" }).toString();
  const doc = await (await googleFetch(url)).json() as DocumentResource;
  if (!doc.revisionId && forWrite) throw conflict();
  const tabs = tabList(doc.tabs ?? []);
  const rows: Row[] = [];
  for (const tab of tabs) {
    const tabId = tab.tabProperties?.tabId;
    if (!tabId) continue;
    if (tabs.length > 1) {
      rows.push({ key: tabId + "/title", text: tab.tabProperties?.title ?? "탭", editable: false, tabId, start: 0, heading: true });
    }
    for (const block of tab.documentTab?.body?.content ?? []) {
      if (block.paragraph) {
        rows.push(readParagraph(block, tabId, Boolean(doc.revisionId)));
      } else if (block.table || block.tableOfContents) {
        rows.push({
          key: tabId + "/block/" + block.startIndex, tabId, start: block.startIndex ?? 0, editable: false,
          text: block.table ? "〔표 · 원본에서 확인〕" : "〔목차 · 원본에서 확인〕",
        });
      }
    }
  }
  return { revision: doc.revisionId ?? "", rows };
}

function publicContent({ revision, rows }: Snapshot): EditableDocument {
  return {
    revision,
    paragraphs: rows.map(({ key, text, editable, heading }) => ({ key, text, editable, style: heading ? "heading" : undefined })),
  };
}

export async function readGoogleDocument(id: string): Promise<EditableDocument> {
  return publicContent(await snapshot(id));
}

function difference(original: string, next: string) {
  // Docs indexes use UTF-16 offsets. Compare entire Unicode code points so neither endpoint splits an emoji.
  const oldChars = Array.from(original);
  const newChars = Array.from(next);
  let head = 0;
  while (head < oldChars.length && head < newChars.length && oldChars[head] === newChars[head]) head++;
  let oldTail = oldChars.length;
  let newTail = newChars.length;
  while (oldTail > head && newTail > head && oldChars[oldTail - 1] === newChars[newTail - 1]) {
    oldTail--;
    newTail--;
  }
  return {
    offset: oldChars.slice(0, head).join("").length,
    remove: oldChars.slice(head, oldTail).join("").length,
    insert: newChars.slice(head, newTail).join(""),
  };
}

export async function saveGoogleDocument(id: string, revision: string, edits: { key: string; text: string }[]): Promise<EditableDocument> {
  const current = await snapshot(id, true);
  if (!revision || revision !== current.revision) throw conflict();
  const byKey = new Map(current.rows.map(row => [row.key, row]));
  const seen = new Set<string>();
  const changes = edits.map(edit => {
    const row = byKey.get(edit.key);
    if (!row || !row.editable || seen.has(edit.key)) throw new HttpError(400, "수정할 문단을 확인해 주세요.");
    if (typeof edit.text !== "string" || /[\u0000-\u0008\u000b-\u001f\ue000-\uf8ff]/u.test(edit.text)) {
      throw new HttpError(400, "문단에 Google Docs에서 지원하지 않는 문자가 있습니다.");
    }
    seen.add(edit.key);
    return { row, next: edit.text };
  });
  // Within each tab, work backwards so earlier indexes keep referring to the read revision.
  changes.sort((a, b) => b.row.start - a.row.start);
  const requests: Record<string, unknown>[] = [];
  for (const { row, next } of changes) {
    if (row.text === next) continue;
    const { offset, remove, insert } = difference(row.text, next);
    const startIndex = row.start + offset;
    const tabId = row.tabId;
    if (remove) {
      requests.push({ deleteContentRange: { range: { startIndex, endIndex: startIndex + remove, tabId } } });
    }
    if (insert) {
      requests.push({ insertText: { location: { index: startIndex, tabId }, text: insert } });
      requests.push({ updateTextStyle: {
        range: { startIndex, endIndex: startIndex + insert.length, tabId }, textStyle: row.style ?? {}, fields: "*",
      } });
    }
  }
  if (!requests.length) return publicContent(current);
  await googleFetch(new URL(DOCUMENTS + id + ":batchUpdate"), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ writeControl: { requiredRevisionId: revision }, requests }),
  });
  return readGoogleDocument(id);
}
