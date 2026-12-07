import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { FileMark } from "@/components/marks/file-mark";
import { FILE_KIND_LABELS, type DriveFile } from "@/lib/types";

export function FileRow({ file }: { file: DriveFile }) {
  const name = file.lastModifiedBy;
  const date = new Date(file.modifiedTime);
  const modified = Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("ko-KR", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "Asia/Seoul",
      }).format(date);
  let color = 0;
  for (const char of name || "") color += char.codePointAt(0) || 0;
  return (
    <div role="listitem">
      <Link
        className="file-row"
        href={"/documents/" + encodeURIComponent(file.id)}
      >
        <span className="file-info">
          <FileMark kind={file.kind} />
          <span className="file-meta">
            <strong>{file.name}</strong>
            <small>{FILE_KIND_LABELS[file.kind]}</small>
          </span>
        </span>
        <span className="modifier">
          {name ? (
            <>
              <i aria-hidden="true" className={"avatar shade-" + (color % 4)}>
                {Array.from(name)[0]}
              </i>
              <span>{name}</span>
            </>
          ) : (
            "—"
          )}
        </span>
        <time className="file-date" dateTime={file.modifiedTime}>
          {modified}
        </time>
        <ChevronRight className="row-tip" size={15} />
      </Link>
    </div>
  );
}
