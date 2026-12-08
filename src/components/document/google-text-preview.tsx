"use client";

import { useEffect, useState } from "react";
import { AlertCircle, LoaderCircle, RotateCw } from "lucide-react";
import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import type { TextPreview } from "@/lib/text-preview";
import type { ExcerptAnchor } from "@/lib/types";
import { readJson } from "./document-request";
import { HighlightedText } from "./highlighted-text";
import { SheetExcerptPreview } from "./sheet-excerpt-preview";
import "./google-text-preview.css";

type PreviewState = { url: string; data: TextPreview } | { url: string; error: string };

/** Google 문서와 시트에서 발췌 당시 사용한 원문을 다시 읽어 해당 위치를 표시한다. */
export const GoogleTextPreview = ({ url, anchor, viewPath, kind }: {
  url: string;
  anchor: ExcerptAnchor;
  viewPath: string;
  kind: TextPreview["kind"];
}) => {
  const [state, setState] = useState<PreviewState>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    readJson<TextPreview>(url, controller.signal).then(data => {
      if (data.kind !== kind) throw new Error("문서 형식이 변경되었습니다. 원문을 다시 열어 주세요.");
      if (!controller.signal.aborted) setState({ url, data });
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setState({
        url, error: error instanceof Error && !(error instanceof TypeError) ? error.message : "문서 원문을 불러올 수 없습니다.",
      });
    });
    return () => controller.abort();
  }, [url, kind, attempt]);
  const current = state?.url === url ? state : undefined;
  const data = current && "data" in current ? current.data : undefined;
  const error = current && "error" in current ? current.error : undefined;
  const found = data?.kind === "doc" && anchor.section === 0 && matchesExcerptAnchor(data.text, anchor);

  return <section className="doc-google-source" aria-label="발췌 위치 보기">
    <div className="doc-pdf-toolbar">
      <span>{kind === "sheet" ? "첫 번째 시트" : "문서 원문"}</span>
      <a className="doc-button" href={viewPath}>PDF 미리보기</a>
    </div>
    {error ? <div className="doc-state" role="alert">
      <AlertCircle aria-hidden="true" /><p>{error}</p>
      <button className="doc-button" onClick={() => { setState(undefined); setAttempt(value => value + 1); }}>
        <RotateCw size={15} />다시 시도
      </button>
    </div> : !data ? <div className="doc-state" role="status">
      <LoaderCircle className="doc-spin" />원문 불러오는 중…
    </div> : data.kind === "sheet" ? (
      <SheetExcerptPreview key={`${anchor.section}.${anchor.start}.${anchor.end}.${anchor.digest}`} sheet={data} anchor={anchor} />
    ) : <>
      {!found && <p className="doc-source-notice" role="status">현재 문서에서 발췌 위치를 찾을 수 없습니다.</p>}
      <article className="doc-source-text" aria-label="문서 본문">
        {found ? <HighlightedText text={data.text} start={anchor.start} end={anchor.end} /> : data.text}
      </article>
    </>}
  </section>;
};
