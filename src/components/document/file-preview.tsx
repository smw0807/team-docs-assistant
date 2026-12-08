import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowUpRight, LoaderCircle, RotateCw } from "lucide-react";
import type { DriveFile, ExcerptAnchor } from "@/lib/types";
import { errorMessage } from "./document-request";
import { MarkdownLoading } from "./markdown-loading";

const MarkdownBody = dynamic(() => import("./markdown/markdown-body"), {
  loading: MarkdownLoading,
});
const PdfExcerptPreview = dynamic(() => import("./pdf-excerpt-preview"), { ssr: false });

/** 형식에 맞는 미리보기를 열고 원문을 읽은 뒤 발췌 좌표를 적용한다. */
export function FilePreview({ url, file, anchor }: { url: string; file: DriveFile; anchor?: ExcerptAnchor | null }) {
  const markdown = file.kind === "markdown";
  const [attempt, setAttempt] = useState(0);
  const [source, setSource] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl = "";
    async function load() {
      setSource(null);
      setFailure("");
      try {
        const response = await fetch(url, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error(await errorMessage(response, "미리보기를 불러올 수 없습니다."));
        if (markdown) {
          const text = await response.text();
          if (!controller.signal.aborted) setSource(text);
        } else {
          const pdf = await response.blob();
          if (controller.signal.aborted) return;
          if (pdf.type !== "application/pdf") throw new Error("PDF 미리보기를 읽을 수 없습니다.");
          objectUrl = URL.createObjectURL(pdf);
          setSource(objectUrl);
        }
      } catch (error) {
        if (!controller.signal.aborted) setFailure(error instanceof Error ? error.message : "미리보기를 불러올 수 없습니다.");
      }
    }
    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, markdown, attempt]);

  if (failure) return (
    <div className="doc-state" role="alert">
      <AlertCircle aria-hidden="true" />
      <p>{failure}</p>
      <div className="doc-actions">
        <button className="doc-button" onClick={() => setAttempt(attempt + 1)}><RotateCw size={15} />다시 시도</button>
        {file.webViewLink && <a className="doc-button" href={file.webViewLink} target="_blank" rel="noreferrer">원본 열기<ArrowUpRight size={15} /></a>}
      </div>
    </div>
  );
  if (source === null) return <div className="doc-state" role="status"><LoaderCircle className="doc-spin" />미리보기 불러오는 중…</div>;
  if (markdown) return <MarkdownBody text={source} anchor={anchor} />;
  if (anchor) return <PdfExcerptPreview source={source} anchor={anchor} fileName={file.name} />;
  return (
    <div className="doc-pdf">
      <div className="doc-pdf-toolbar">
        <span>{file.kind === "sheet" ? "스프레드시트 · PDF 미리보기" : "PDF 미리보기"}</span>
        <a href={source} target="_blank" rel="noreferrer">새 탭에서 보기<ArrowUpRight size={14} /></a>
      </div>
      <iframe src={source} title={file.name + " 미리보기"} />
    </div>
  );
}
