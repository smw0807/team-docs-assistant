import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown, ArrowRight, BookOpen, CircleAlert, Clock3,
  FolderSearch, MessageSquareText, Search, SlidersHorizontal,
} from "lucide-react";
import { FILE_KIND_LABELS, type DriveFile, type FileKind } from "@/lib/types";
import { FileRow } from "./file-row";
import { libraryLink } from "./library-navigation";
import { readJson, type Session } from "./workspace-api";

type Listing = {
  files: DriveFile[];
  nextPageToken?: string;
  mode: Session["mode"];
};

type FilesSectionProps = {
  query: string;
  library: boolean;
  kind?: FileKind;
  mode: Session["mode"];
};

/** 최근 문서, 파일 검색 결과와 라이브러리 목록을 표시한다. */
export function FilesSection({
  query,
  library,
  kind,
  mode,
}: FilesSectionProps) {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [next, setNext] = useState<string>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const fetchPage = useCallback(
    async (pageToken?: string, signal?: AbortSignal) => {
      const typeQuery = kind === "markdown" ? "마크다운" : kind && FILE_KIND_LABELS[kind];
      const params = new URLSearchParams({ q: library ? typeQuery || "" : query });
      if (pageToken) params.set("pageToken", pageToken);
      const data = await readJson<Listing>("/api/files?" + params, signal);
      if (data.mode !== mode)
        throw new Error(
          "계정 연결 상태가 바뀌었습니다. 페이지를 새로 고쳐 주세요.",
        );
      return data;
    },
    [query, library, kind, mode],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchPage(undefined, controller.signal)
      .then((data) => {
        setFiles(data.files);
        setNext(data.nextPageToken);
        setError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [fetchPage, attempt]);

  const loadMore = async () => {
    if (!next || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await fetchPage(next);
      setFiles((prior) => [
        ...new Map(
          [...prior, ...data.files].map((file) => [file.id, file]),
        ).values(),
      ]);
      setNext(data.nextPageToken);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "문서를 더 불러오지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  };
  const searchResult = !!query && !library;
  const recent = !library && !searchResult;
  const shown = recent ? files.slice(0, 5) : files;

  return (
    <section
      aria-labelledby="files-heading"
      className="files-section"
    >
      {searchResult && (
        <div className="chat-query">
          <MessageSquareText size={15} />
          <span>{query}</span>
        </div>
      )}
      <div className="list-heading">
        <div className="list-heading-title">
          {recent ? (
            <Clock3 size={19} />
          ) : searchResult ? (
            <FolderSearch size={19} />
          ) : (
            <BookOpen size={19} />
          )}
          <h2 id="files-heading">
            {recent
              ? "최근 수정한 문서"
              : searchResult
                ? "파일 검색 결과"
                : "문서 목록"}
          </h2>
          {!recent && !busy && !error && (
            <span className="count">
              {files.length}
              {next ? "+" : ""}
            </span>
          )}
        </div>
        {recent ? (
          <Link href={libraryLink()}>
            전체 보기
            <ArrowRight size={14} />
          </Link>
        ) : (
          !searchResult && (
            <span className="sort-label">
              <SlidersHorizontal size={13} />
              최근 수정순
            </span>
          )
        )}
      </div>
      {error && (
        <div role="alert" className="notice">
          <CircleAlert size={16} />
          {error}
          <button
            onClick={() => {
              if (next) void loadMore();
              else {
                setBusy(true);
                setError("");
                setAttempt((v) => v + 1);
              }
            }}
          >
            다시 시도
          </button>
        </div>
      )}
      {shown.length > 0 ? (
        <div className="file-table" role="list">
          <div className="file-table-head" aria-hidden="true">
            <span>문서 이름</span>
            <span>수정한 사람</span>
            <span>최근 수정 {!searchResult && <ArrowDown size={11} />}</span>
            <span />
          </div>
          {shown.map((file) => (
            <FileRow key={file.id} file={file} />
          ))}
        </div>
      ) : busy ? (
        <div role="status" className="data-state">
          <span className="loader" />
          문서를 불러오는 중입니다.
        </div>
      ) : (
        !next && !error && (
          <div className="data-state">
            <Search size={24} />
            <strong>
              {searchResult ? "검색 결과가 없습니다" : "표시할 문서가 없습니다"}
            </strong>
            <span>
              {searchResult
                ? "다른 검색어나 짧은 문서 이름으로 다시 찾아보세요."
                : "공유 드라이브의 파일 유형과 접근 권한을 확인하세요."}
            </span>
          </div>
        )
      )}
      {next && (!recent || shown.length < 5) && (
        <button className="load-more" disabled={busy} onClick={loadMore}>
          {busy ? "불러오는 중…" : "문서 더 보기"}
        </button>
      )}
    </section>
  );
}
