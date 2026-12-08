import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { FileMark } from "@/components/marks/file-mark";
import { excerptHref } from "@/lib/excerpt-anchor";
import { FILE_KIND_LABELS, type ExcerptSearchResult } from "@/lib/types";

type ExcerptSourceProps = {
  source: ExcerptSearchResult["sources"][number];
};

/** 파일명은 첫 발췌로, 각 위치 링크는 그 구절로 바로 연결한다. */
export const ExcerptSource = ({ source }: ExcerptSourceProps) => {
  const { file, excerpts } = source;

  return (
    <article className="excerpt-source">
      <h3>
        <Link
          href={excerpts[0] ? excerptHref(file.id, excerpts[0].anchor) : "/documents/" + encodeURIComponent(file.id)}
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
      {excerpts.map(({ text, location, anchor }, index) => {
        // 한 줄에서 둘 이상의 구절이 나올 때 각 링크를 구별할 수 있게 한다.
        const label = excerpts.some((item, i) => i !== index && item.location === location)
          ? `${location} · 발췌 ${index + 1}` : location;
        return <figure key={location + text}>
          <figcaption>
            <Link href={excerptHref(file.id, anchor)} aria-label={file.name + " " + label + " 발췌 위치 보기"}>
              {label}<ChevronRight size={13} aria-hidden="true" />
            </Link>
          </figcaption>
          <blockquote>{text}</blockquote>
        </figure>;
      })}
    </article>
  );
};
