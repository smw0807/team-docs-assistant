"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  CircleAlert,
  Clock3,
  FolderClosed,
  FolderSearch,
  Layers2,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { FILE_KIND_LABELS, type DriveFile, type FileKind } from "@/lib/types";
import { DriveMark, FileMark, FolderArt, FolioMark } from "./marks";

type Session = {
  configured: boolean;
  connected: boolean;
  email?: string;
  mode: "demo" | "google";
};
type Listing = {
  files: DriveFile[];
  nextPageToken?: string;
  mode: Session["mode"];
};
type WorkspaceProps = {
  query: string;
  library: boolean;
  kind?: DriveFile["kind"];
  authError?: string;
};

async function readJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: "no-store", signal });
  const data = await response.json().catch(() => null);
  if (!response.ok || data == null)
    throw new Error(
      data?.error || "문서를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
    );
  return data as T;
}

const suggestions = [
  "온보딩 가이드 찾아줘",
  "최근 회의록 보여줘",
  "제품 로드맵 찾아줘",
];
const libraryUrl = "/?view=library";
const fileKinds = Object.keys(FILE_KIND_LABELS) as FileKind[];
function libraryLink(kind?: FileKind) {
  return kind ? libraryUrl + "&kind=" + kind : libraryUrl;
}

export function Workspace({ query, library, kind, authError }: WorkspaceProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sessionTry, setSessionTry] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const router = useRouter();
  const searchBox = useRef<HTMLTextAreaElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    readJson<Session>("/api/session", controller.signal)
      .then((data) => {
        setSession(data);
        setSessionError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setSessionError(error.message);
      });
    return () => controller.abort();
  }, [sessionTry]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !drawer.current?.open
      ) {
        event.preventDefault();
        if (searchBox.current) searchBox.current.focus();
        else router.push("/#search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [router]);

  useEffect(() => {
    if (!mobileOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileOpen]);

  useEffect(() => {
    if (dialogOpen) drawer.current?.showModal();
    else drawer.current?.close();
  }, [dialogOpen]);

  const doSearch = (value: string) => {
    const q = value.trim();
    if (!q) return;
    setMobileOpen(false);
    router.push("/?q=" + encodeURIComponent(q));
  };
  const title = library
    ? kind ? FILE_KIND_LABELS[kind] : "문서 라이브러리"
    : "문서 어시스턴트";
  const closeMenu = () => setMobileOpen(false);

  return (
    <div
      className={`workspace ${mobileOpen ? "menu-open" : ""} ${collapsed ? "sidebar-collapsed" : ""}`}
    >
      <a className="skip-link" href="#workspace-main">
        본문으로 이동
      </a>
      {mobileOpen && (
        <button
          className="sidebar-mask"
          onClick={closeMenu}
          aria-label="탐색 메뉴 닫기"
        />
      )}
      <aside
        className="sidebar"
        aria-label="워크스페이스 탐색"
        inert={collapsed && !mobileOpen}
      >
        <div className="brand-row">
          <Link
            className="wordmark"
            href="/"
            onClick={closeMenu}
            aria-label="Folio 홈"
          >
            <FolioMark />
            Folio
          </Link>
          <button
            className="icon-button collapse-button"
            aria-label="사이드바 접기"
            onClick={() => {
              setCollapsed(true);
              closeMenu();
            }}
          >
            <PanelLeftClose size={17} />
          </button>
        </div>
        <nav className="side-nav" aria-label="주 메뉴" onClick={closeMenu}>
          <div className="side-label">워크스페이스</div>
          <Link
            href="/"
            aria-current={!library ? "page" : undefined}
            className={!library ? "active" : ""}
          >
            <Sparkles size={18} />
            문서 어시스턴트
          </Link>
          <Link
            href={libraryUrl}
            aria-current={library && !kind ? "page" : undefined}
            className={library && !kind ? "active" : ""}
          >
            <Layers2 size={18} />
            문서 라이브러리
          </Link>
          <div className="nav-rule" />
          <div className="side-label">파일 유형</div>
          {fileKinds.map((fileKind) => (
            <Link
              key={fileKind}
              href={libraryLink(fileKind)}
              aria-current={library && kind === fileKind ? "page" : undefined}
              className={library && kind === fileKind ? "active" : ""}
            >
              <span className={`type-dot ${fileKind}`} />
              {FILE_KIND_LABELS[fileKind]}
            </Link>
          ))}
          {session && (
            <SearchHistory
              key={JSON.stringify([session.email, session.mode, query])}
              storageKey={"folio:search:" + (session.email || session.mode)}
              query={query}
            />
          )}
        </nav>
        <button
          className="drive-account"
          onClick={() => {
            closeMenu();
            setDialogOpen(true);
          }}
        >
          <span className="drive-tile">
            <DriveMark />
          </span>
          <span>
            <strong>Google Drive</strong>
            <small>
              {session?.connected ? "계정 연결됨" : "드라이브 연결"}
            </small>
          </span>
          <ChevronRight size={15} />
        </button>
      </aside>

      <div className="work-area" inert={mobileOpen}>
        <header className="top-bar">
          <button
            className="icon-button menu-button"
            aria-label="탐색 메뉴 열기"
            onClick={() => {
              if (window.matchMedia("(max-width: 750px)").matches)
                setMobileOpen(true);
              setCollapsed(false);
            }}
          >
            <Menu size={19} />
          </button>
          <div className="breadcrumbs">
            <FolderClosed size={15} />
            <span>워크스페이스</span>
            <span className="slash">/</span>
            <strong>{title}</strong>
          </div>
          <button className="status-tag" onClick={() => setDialogOpen(true)}>
            <span className="status-dot" />
            {session?.connected
              ? "드라이브 연결됨"
              : session
                ? "데모 공간"
                : "연결 확인 중"}
          </button>
        </header>
        <main id="workspace-main" className="workspace-main">
          {authError && (
            <p role="alert" className="notice">
              <CircleAlert size={16} />
              {authError}
            </p>
          )}
          {sessionError && (
            <div role="alert" className="notice">
              {sessionError}
              <button onClick={() => setSessionTry((i) => i + 1)}>
                다시 연결
              </button>
            </div>
          )}
          {library ? (
            <div className="library-heading">
              <div className="section-kicker">
                <Layers2 size={16} />
                공유 드라이브
              </div>
              <h1>{title}</h1>
              <p>팀 문서를 살펴보고 바로 열어보세요.</p>
              <div className="kind-tabs" aria-label="파일 유형">
                <Link aria-current={!kind ? "page" : undefined} href={libraryUrl}>
                  전체
                </Link>
                {fileKinds.map((fileKind) => (
                  <Link
                    key={fileKind}
                    aria-current={fileKind === kind ? "page" : undefined}
                    href={libraryLink(fileKind)}
                  >
                    {FILE_KIND_LABELS[fileKind]}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="hero-icon">
                    <Sparkles size={20} strokeWidth={1.6} />
                  </div>
                  <h1>어떤 문서를 찾고 계신가요?</h1>
                  <p>팀 드라이브에서 찾고 싶은 문서를 편하게 물어보세요.</p>
                </div>
                <FolderArt />
              </section>
              <SearchComposer
                key={query}
                initial={query}
                onSearch={doSearch}
                inputRef={searchBox}
              />
              <div className="suggestions" aria-label="추천 검색">
                <span>
                  <Sparkles size={13} />
                  추천 검색
                </span>
                {suggestions.map((text) => (
                  <button key={text} onClick={() => doSearch(text)}>
                    {text}
                    <ArrowUpRight size={12} />
                  </button>
                ))}
              </div>
            </>
          )}
          {session && (
            <FilesSection
              key={JSON.stringify([query, library, kind, session.mode])}
              query={query}
              library={library}
              kind={kind}
              mode={session.mode}
            />
          )}
        </main>
      </div>

      <dialog
        ref={drawer}
        aria-labelledby="connection-title"
        className="connection-dialog"
        onClose={() => setDialogOpen(false)}
        onClick={(event) => {
          if (event.target === drawer.current) setDialogOpen(false);
        }}
      >
        <div className="dialog-content">
          <div className="dialog-top">
            <span className="dialog-drive">
              <DriveMark />
            </span>
            <button
              className="icon-button"
              aria-label="닫기"
              onClick={() => setDialogOpen(false)}
            >
              <X size={18} />
            </button>
          </div>
          <h2 id="connection-title">Google Drive 연결</h2>
          {session?.connected ? (
            <>
              <p>
                {session.email || "Google 계정"}으로 팀 공유 드라이브를 사용하고
                있습니다.
              </p>
              <form method="post" action="/api/auth/logout">
                <button className="button-outline" type="submit">
                  로그아웃
                </button>
              </form>
            </>
          ) : session?.configured ? (
            <>
              <p>
                팀 Google 계정으로 로그인하면 접근 권한이 있는 문서를 검색하고
                편집할 수 있습니다.
              </p>
              <a className="primary-link" href="/api/auth/login">
                Google 계정으로 연결
                <ArrowRight size={16} />
              </a>
            </>
          ) : (
            <>
              <p>지금은 샘플 문서로 검색과 편집을 체험할 수 있습니다.</p>
              <p>
                팀 드라이브를 연결하려면 프로젝트의 <code>.env.local</code>에
                Google OAuth 클라이언트 정보와 공유 드라이브 ID, 세션 키를
                설정하세요. 설정 순서는 프로젝트 README에 있습니다.
              </p>
              <button
                className="button-outline"
                onClick={() => setDialogOpen(false)}
              >
                확인
              </button>
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}

function SearchHistory({
  storageKey,
  query,
}: {
  storageKey: string;
  query: string;
}) {
  const [history] = useState<string[]>(() => {
    let previous: string[] = [];
    try {
      const stored: unknown = JSON.parse(
        sessionStorage.getItem(storageKey) || "[]",
      );
      if (Array.isArray(stored))
        previous = stored.filter(
          (term): term is string => typeof term === "string",
        );
    } catch {
      /* Search works with session storage disabled. */
    }
    return query
      ? [query, ...previous.filter((term) => term !== query)].slice(0, 5)
      : previous;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(history));
    } catch {
      /* Storage is optional. */
    }
  }, [storageKey, history]);
  if (!history.length) return null;
  return (
    <>
      <div className="nav-rule" />
      <div className="side-label">최근 검색</div>
      {history.map((term) => (
        <Link
          className="history-item"
          href={"/?q=" + encodeURIComponent(term)}
          key={term}
        >
          <Clock3 size={15} />
          <span>{term}</span>
        </Link>
      ))}
    </>
  );
}

function SearchComposer({
  initial,
  onSearch,
  inputRef,
}: {
  initial: string;
  onSearch: (value: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (window.location.hash === "#search") inputRef.current?.focus();
  }, [inputRef]);
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(value);
      }}
    >
      <textarea
        id="search"
        ref={inputRef}
        rows={2}
        aria-label="문서 검색어"
        maxLength={300}
        placeholder="문서 이름이나 기억나는 내용을 입력하세요…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.nativeEvent.keyCode !== 229
          ) {
            e.preventDefault();
            onSearch(value);
          }
        }}
      />
      <div className="composer-bottom">
        <span className="search-source">
          <DriveMark />
          공유 드라이브
        </span>
        <button
          type="submit"
          aria-label="문서 검색"
          disabled={!value.trim()}
          className="send-button"
        >
          <ArrowUp size={19} />
        </button>
      </div>
    </form>
  );
}

function FilesSection({
  query,
  library,
  kind,
  mode,
}: Omit<WorkspaceProps, "authError"> & { mode: Session["mode"] }) {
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
      aria-label={recent ? "최근 수정한 문서" : "문서 목록"}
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
          <h2>
            {recent
              ? "최근 수정한 문서"
              : searchResult
                ? "검색 결과"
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
          <Link href={libraryUrl}>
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

function FileRow({ file }: { file: DriveFile }) {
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
