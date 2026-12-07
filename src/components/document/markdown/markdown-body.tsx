import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MarkdownImageAlt } from "./markdown-image-alt";
import { MarkdownLink } from "./markdown-link";
import { MarkdownTable } from "./markdown-table";

export default function MarkdownBody({ text }: { text: string }) {
  return (
    <article className="doc-paper doc-markdown" aria-label="Markdown 본문">
      {text.trim() ? (
        <Markdown
          remarkPlugins={[remarkGfm]}
          skipHtml
          components={{ a: MarkdownLink, img: MarkdownImageAlt, table: MarkdownTable }}
        >
          {text}
        </Markdown>
      ) : <p className="doc-empty">문서에 표시할 본문이 없습니다.</p>}
    </article>
  );
}
