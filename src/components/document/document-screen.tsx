"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, ArrowLeft, ArrowUpRight, Check, ChevronRight,
  Clock3, FileText, LoaderCircle, LockKeyhole, Pencil, RotateCw, Save,
} from "lucide-react";
import { FILE_KIND_LABELS, type DriveFile, type EditableDocument } from "@/lib/types";
import { matchesExcerptAnchor, parseExcerptHash } from "@/lib/excerpt-anchor";
import { errorMessage, readJson } from "./document-request";
import { FilePreview } from "./file-preview";
import { GoogleTextPreview } from "./google-text-preview";
import { HighlightedText } from "./highlighted-text";
import { useExcerptHash } from "./use-excerpt-hash";
import { useUnsavedChanges } from "./use-unsaved-changes";
import "./document.css";

type FileResponse = { file: DriveFile; mode: "demo" | "google" };
type Snapshot = FileResponse & { content?: EditableDocument };

function formattedDate(raw: string) {
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("ko-KR", {
    year: "numeric", month: "long", day: "numeric",
  }).format(date);
}

/** 파일을 열고 출처 링크로 들어오면 같은 원문에서 검증한 구절을 강조한다. */
export function DocumentScreen({ id, editing }: { id: string; editing: boolean }) {
  const stem = "/api/files/" + encodeURIComponent(id);
  const viewPath = "/documents/" + encodeURIComponent(id);
  const hash = useExcerptHash();
  const anchor = useMemo(() => editing ? null : parseExcerptHash(hash), [hash, editing]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"save" | "reload" | null>(null);
  const [saveError, setSaveError] = useState("");
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const writeBusy = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoadError("");
      try {
        const data = await readJson<FileResponse>(stem, controller.signal);
        const needsContent = data.file.kind === "doc" && (editing ? data.file.canEdit : data.mode === "demo");
        const content = needsContent ? await readJson<EditableDocument>(stem + "/content", controller.signal) : undefined;
        if (!controller.signal.aborted) setSnapshot({ ...data, content });
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "문서를 불러올 수 없습니다.");
      }
    }
    void load();
    return () => controller.abort();
  }, [stem, editing, attempt]);

  const file = snapshot?.file;
  const content = snapshot?.content;
  // 데모 문서의 검색 섹션은 소제목을 제외한 본문 문단 순서다.
  const paragraphAtAnchor = anchor && content?.paragraphs.filter(p => p.style !== "heading")[anchor.section];
  const selectedKey = anchor && paragraphAtAnchor && matchesExcerptAnchor(paragraphAtAnchor.text, anchor)
    ? paragraphAtAnchor.key : undefined;
  const edits = (content?.paragraphs ?? [])
    .filter(p => p.editable && draft[p.key] !== undefined && draft[p.key] !== p.text)
    .map(p => ({ key: p.key, text: draft[p.key] }));
  const dirty = edits.length > 0;
  useUnsavedChanges(dirty);

  async function save() {
    if (!snapshot || !content || !dirty || writeBusy.current || conflict) return;
    writeBusy.current = true;
    setBusy("save");
    setSaveError("");
    try {
      const response = await fetch(stem + "/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: content.revision, edits }),
      });
      if (!response.ok) {
        if ([409, 412].includes(response.status)) {
          setConflict(true);
          setSaveError("다른 팀원이 문서를 수정했습니다. 작성 중인 내용은 이 화면에 남아 있습니다. 필요한 부분을 복사한 뒤 최신 버전을 불러오세요.");
          return;
        }
        throw new Error(await errorMessage(response, "저장하지 못했습니다. 다시 시도해 주세요."));
      }
      const updated = await response.json() as EditableDocument;
      setSnapshot({ ...snapshot, content: updated });
      setDraft({});
      setSaved(true);
      // Drive returns updated author and timestamps separately from the Docs revision.
      void readJson<FileResponse>(stem).then(metadata => {
        setSnapshot(current => current?.mode === metadata.mode ? { ...current, file: metadata.file } : current);
      }).catch(() => {});
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "저장하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
      writeBusy.current = false;
    }
  }

  async function reloadContent() {
    if (!snapshot || writeBusy.current) return;
    if (dirty && !window.confirm("현재 수정 사항을 버리고 최신 버전을 불러올까요?")) return;
    writeBusy.current = true;
    setBusy("reload");
    try {
      const updated = await readJson<EditableDocument>(stem + "/content");
      setSnapshot({ ...snapshot, content: updated });
      setDraft({});
      setSaveError("");
      setConflict(false);
      setSaved(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "최신 버전을 불러오지 못했습니다.");
    } finally {
      setBusy(null);
      writeBusy.current = false;
    }
  }

  const canEditHere = file?.kind === "doc" && file.canEdit;
  const modified = file && formattedDate(file.modifiedTime);
  const readonly = editing && !canEditHere;
  const hasProtectedText = editing && content?.paragraphs.some(paragraph => !paragraph.editable);

  return (
    <main className="doc-screen">
      <header className="doc-topbar">
        <div className="doc-topbar-inner">
          <nav aria-label="문서 탐색" className="doc-nav">
            <Link href="/" className="doc-back"><ArrowLeft size={16} /><span>문서 검색</span></Link>
            <ChevronRight size={14} className="doc-nav-divider" />
            <span>{editing ? "문서 편집" : "문서 보기"}</span>
          </nav>
          {file && <div className="doc-actions">
            {editing ? <>
              <Link href={viewPath} className="doc-button">문서 보기</Link>
              {canEditHere && <button className="doc-button doc-primary" onClick={save} disabled={!dirty || !!busy || conflict}>
                {busy === "save" ? <LoaderCircle className="doc-spin" size={15} /> : <Save size={15} />}
                {busy === "save" ? "저장 중" : "저장"}
              </button>}
            </> : <>
              {file.webViewLink && <a href={file.webViewLink} target="_blank" rel="noreferrer" className="doc-button doc-original">원본 열기<ArrowUpRight size={15} /></a>}
              {canEditHere && <Link href={viewPath + "/edit"} className="doc-button doc-primary"><Pencil size={14} />편집</Link>}
            </>}
          </div>}
        </div>
      </header>

      {!file ? <div className="doc-state doc-initial" role={loadError ? "alert" : "status"}>
        {loadError ? <><AlertCircle /><p>{loadError}</p><button className="doc-button" onClick={() => setAttempt(attempt + 1)}><RotateCw size={15} />다시 시도</button></> :
          <><LoaderCircle className="doc-spin" />문서 불러오는 중…</>}
      </div> : <div className="doc-workspace">
        <div className="doc-heading">
          <div className="doc-filetype"><span className="doc-icon"><FileText size={18} /></span>{FILE_KIND_LABELS[file.kind]}</div>
          <h1>{file.name}</h1>
          <div className="doc-meta">
            {snapshot.mode === "demo" && <span className="doc-demo-label">데모 문서</span>}
            {modified && <span><Clock3 size={13} />{modified} 수정</span>}
            {file.lastModifiedBy && <span>수정한 사람 {file.lastModifiedBy}</span>}
            {editing && canEditHere ?
              <span className="doc-save-status" role="status">
                {dirty ? <><i />저장 전</> : saved ? <><Check size={14} />저장됨</> : <><Pencil size={12} />편집 중</>}
              </span> : !file.canEdit && <span><LockKeyhole size={12} />읽기 전용</span>}
          </div>
        </div>
        {!editing && hash.startsWith("#excerpt=") && !anchor && <p className="doc-error-banner" role="status">발췌 위치 링크를 읽을 수 없습니다.</p>}
        {saveError && <div className="doc-error-banner" role="alert">
          <AlertCircle size={18} />
          <div><p>{saveError}</p>
            {conflict ?
              <button className="doc-button" disabled={!!busy} onClick={reloadContent}><RotateCw size={14} />최신 버전 불러오기</button> :
              <button className="doc-button" disabled={!!busy || !dirty} onClick={save}>다시 저장</button>}
          </div>
        </div>}
        {hasProtectedText && <aside className="doc-edit-note">
          <LockKeyhole size={15} />
          <span>복잡한 서식이나 개체가 포함된 문단은 원본에서 편집할 수 있습니다.</span>
          {file.webViewLink && <a href={file.webViewLink} target="_blank" rel="noreferrer">원본 열기<ArrowUpRight size={13} /></a>}
        </aside>}
        {readonly ? <div className="doc-state doc-paper">
          <LockKeyhole />
          <p>{file.kind === "doc" ? "이 문서를 수정하려면 편집 권한이 필요합니다." : "이 파일은 뷰어에서 확인할 수 있습니다."}</p>
          <Link href={viewPath} className="doc-button">문서 보기</Link>
        </div> : content ? <article className={"doc-paper" + (editing ? " doc-editor" : "")} aria-label={editing ? "문서 본문 편집" : "문서 본문"}>
          {anchor && selectedKey === undefined && <p role="status" className="doc-error-banner">현재 문서에서 발췌 위치를 찾을 수 없습니다.</p>}
          {(!content.paragraphs.length || (!editing && content.paragraphs.every(p => !p.text.trim()))) && <p className="doc-empty">문서에 표시할 본문이 없습니다.</p>}
          {content.paragraphs.map((paragraph, index) => {
            const heading = paragraph.style === "heading";
            if (!editing || !paragraph.editable) {
              const Block = heading ? "h2" : "p";
              return <Block key={paragraph.key} className={heading ? "doc-section-heading" : "doc-paragraph"}>
                {anchor && selectedKey === paragraph.key
                  ? <HighlightedText text={paragraph.text} start={anchor.start} end={anchor.end} />
                  : paragraph.text || "\u00a0"}
              </Block>;
            }
            const value = draft[paragraph.key] ?? paragraph.text;
            return <div className={"doc-field" + (heading ? " doc-field-heading" : "")} key={paragraph.key}>
              <div className="doc-field-mirror" aria-hidden="true">{value + " "}</div>
              <textarea rows={1} aria-label={String(index + 1) + "번째 문단"} value={value} readOnly={!!busy}
                onChange={event => {
                  const text = event.target.value;
                  setDraft(previous => ({ ...previous, [paragraph.key]: text }));
                  setSaved(false);
                }} />
            </div>;
          })}
        </article> : anchor && snapshot.mode === "google" && (file.kind === "doc" || file.kind === "sheet") ? (
          <GoogleTextPreview url={stem + "/preview?format=source"} kind={file.kind} viewPath={viewPath} anchor={anchor} />
        ) : <FilePreview key={file.id} url={stem + "/preview"} file={file} anchor={anchor} />}
      </div>}
    </main>
  );
}
