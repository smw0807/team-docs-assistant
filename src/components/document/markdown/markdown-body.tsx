"use client";

import { useEffect, useRef } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import type { ExcerptAnchor } from "@/lib/types";
import { focusExcerpt } from "../focus-excerpt";
import { highlightMarkdown } from "./highlight-markdown";
import { MarkdownImageAlt } from "./markdown-image-alt";
import { MarkdownLink } from "./markdown-link";
import { MarkdownTable } from "./markdown-table";

/** 원래 Markdown 서식을 유지하고 출처 링크가 지정한 구절로 이동한다. */
export default function MarkdownBody({ text, anchor }: { text: string; anchor?: ExcerptAnchor | null }) {
  const article = useRef<HTMLElement>(null);
  const target = anchor?.section === 0 && matchesExcerptAnchor(text, anchor) ? anchor : null;
  useEffect(() => {
    if (!target) return;
    const mark = article.current?.querySelector<HTMLElement>(".excerpt-highlight");
    if (mark) focusExcerpt(mark);
  }, [target, text]);

  return (
    <article className="doc-paper doc-markdown" aria-label="Markdown 본문" ref={article}>
      {anchor && !target && <p className="doc-edit-note" role="status">현재 문서에서 발췌 위치를 찾을 수 없습니다.</p>}
      {text.trim() ? (
        <Markdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={target ? [[highlightMarkdown, target]] : []}
          skipHtml
          components={{ a: MarkdownLink, img: MarkdownImageAlt, table: MarkdownTable }}
        >
          {text}
        </Markdown>
      ) : <p className="doc-empty">문서에 표시할 본문이 없습니다.</p>}
    </article>
  );
}
