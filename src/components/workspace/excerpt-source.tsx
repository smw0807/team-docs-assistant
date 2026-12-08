import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { FileMark } from "@/components/marks/file-mark";
import { FILE_KIND_LABELS, type ExcerptSearchResult } from "@/lib/types";

type ExcerptSourceProps = {
  source: ExcerptSearchResult["sources"][number];
};

/** 한 문서에서 찾은 원문 구절과 각 위치를 묶어 출처 파일로 연결한다. */
export const ExcerptSource = ({ source }: ExcerptSourceProps) => {
  const { file, excerpts } = source;

  return (
    <article className="excerpt-source">
      <h3>
        <Link
          href={"/documents/" + encodeURIComponent(file.id)}
          className="excerpt-source-link"
          aria-label={file.name + " 원문 보기"}
        >
          <FileMark kind={file.kind} />
          <span>
            <small>출처 · {FILE_KIND_LABELS[file.kind]}</small>
            <strong>{file.name}</strong>
          </span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </h3>
      {excerpts.map(({ text, location }) => (
        <figure key={location + text}>
          <figcaption>{location}</figcaption>
          <blockquote>{text}</blockquote>
        </figure>
      ))}
    </article>
  );
};
