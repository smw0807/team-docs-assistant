import type { FileKind } from "@/lib/types";

export function FileMark({ kind }: { kind: FileKind }) {
  return (
    <span className={`file-mark ${kind}`} aria-hidden="true">
      <i className="file-page">
        {kind === "doc" && <i className="file-lines" />}
        {kind === "sheet" && <i className="file-grid" />}
        {kind === "pdf" && <b>PDF</b>}
        {kind === "markdown" && <b>MD</b>}
      </i>
    </span>
  );
}
