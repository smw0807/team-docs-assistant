import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownBody({ text }: { text: string }) {
  return (
    <article className="doc-paper doc-markdown" aria-label="Markdown 본문">
      {text.trim() ? (
        <Markdown
          remarkPlugins={[remarkGfm]}
          skipHtml
          components={{
            a({ href, id, children }) {
              if (href?.startsWith("#")) return <a href={href} id={id}>{children}</a>;
              if (href && /^(https?:\/\/|mailto:)/i.test(href)) {
                return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
              }
              return <span>{children}</span>;
            },
            img({ alt }) {
              return <span className="doc-image-alt">{alt || "이미지"}</span>;
            },
            table({ children }) {
              return <div className="doc-table-scroll"><table>{children}</table></div>;
            },
          }}
        >
          {text}
        </Markdown>
      ) : <p className="doc-empty">문서에 표시할 본문이 없습니다.</p>}
    </article>
  );
}
