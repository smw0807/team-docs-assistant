import type { FileKind } from "@/lib/types";

export function FolioMark() {
  return (
    <span className="folio-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function DriveMark() {
  return (
    <span className="drive-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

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

export function FolderArt() {
  return (
    <div className="folder-art" aria-hidden="true">
      <div className="folder-shadow" />
      <div className="folder-back" />
      <div className="folder-tab" />
      <div className="paper paper-back">
        <i />
        <i />
        <i />
      </div>
      <div className="paper paper-front">
        <b />
        <i />
        <i />
        <i />
      </div>
      <div className="folder-cover">
        <span className="folder-label">
          <i />
          <i />
        </span>
      </div>
      <div className="art-spark spark-one">✦</div>
      <div className="art-spark spark-two">✧</div>
    </div>
  );
}
