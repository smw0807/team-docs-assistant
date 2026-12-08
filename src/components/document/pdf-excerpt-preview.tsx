"use client";

import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ExcerptAnchor } from "@/lib/types";
import { focusExcerpt } from "./focus-excerpt";
import { renderPdfExcerpt } from "./render-pdf-excerpt";
import "./pdf-excerpt.css";

type Props = { source: string; anchor: ExcerptAnchor; fileName: string };
type Outcome = { anchor: ExcerptAnchor; source: string; page: number | null; error?: string };

/** 발췌 쪽의 원래 레이아웃 위에서 강조한 첫 글자로 이동한다. */
export default function PdfExcerptPreview({ source, anchor, fileName }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [outcome, setOutcome] = useState<Outcome>();
  const current = outcome?.anchor === anchor && outcome.source === source ? outcome : undefined;
  useEffect(() => {
    const host = container.current;
    if (!host) return;
    const controller = new AbortController();
    void renderPdfExcerpt(host, source, anchor, controller.signal)
      .then(page => {
        if (!controller.signal.aborted) setOutcome({ source, anchor, page });
      })
      .catch(() => {
        if (!controller.signal.aborted) setOutcome({ source, anchor, page: null, error: "PDF의 발췌 위치를 표시할 수 없습니다." });
      });
    return () => {
      controller.abort();
      host.replaceChildren();
    };
  }, [source, anchor]);
  useEffect(() => {
    const mark = container.current?.querySelector("mark");
    if (current?.page && mark) focusExcerpt(mark);
  }, [current]);

  return (
    <div className="doc-pdf">
      <div className="doc-pdf-toolbar">
        <span>{current?.page ? `발췌 위치 · ${current.page}쪽` : "PDF 미리보기"}</span>
        <a href={current?.page ? source + "#page=" + current.page : source} target="_blank" rel="noreferrer">
          전체 PDF 열기<ArrowUpRight size={14} />
        </a>
      </div>
      {!current && <div className="doc-state" role="status"><LoaderCircle className="doc-spin" />발췌 위치를 찾는 중…</div>}
      {current?.page === null && (
        <>
          <p className="pdf-excerpt-status" role="status">{current.error || "현재 문서에서 발췌 위치를 찾을 수 없습니다."}</p>
          <iframe src={source} title={fileName + " 미리보기"} />
        </>
      )}
      <div ref={container} className="pdf-excerpt-page" hidden={current?.page === null}
        aria-label={current?.page ? `${fileName} · ${current.page}쪽` : undefined} />
    </div>
  );
}
