"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, CircleAlert, FolderClosed, Layers2, Menu, Sparkles } from "lucide-react";
import { FolderArt } from "@/components/marks/folder-art";
import { isContentQuestion } from "@/lib/search";
import { FILE_KIND_LABELS, type FileKind } from "@/lib/types";
import { ConnectionDialog } from "./connection-dialog";
import { ExcerptsSection } from "./excerpts-section";
import { FilesSection } from "./files-section";
import { fileKinds, libraryLink } from "./library-navigation";
import { SearchComposer } from "./search-composer";
import { readJson, type Session } from "./workspace-api";
import { WorkspaceSidebar } from "./workspace-sidebar";

type WorkspaceProps = {
  query: string;
  library: boolean;
  kind?: FileKind;
  authError?: string;
};

const suggestions = [
  { label: "파일 검색", queries: ["온보딩 문서 찾아줘", "최근 회의록 보여줘"] },
  { label: "본문 발췌", queries: ["온보딩 내용을 보여줘", "문구 검토 담당자를 알려줘"] },
];

/** 검색 의도에 맞는 결과와 라이브러리, 계정 연결 상태를 표시한다. */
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
      <WorkspaceSidebar
        session={session}
        query={query}
        library={library}
        kind={kind}
        inert={collapsed && !mobileOpen}
        onCloseMenu={closeMenu}
        onCollapse={() => {
          setCollapsed(true);
          closeMenu();
        }}
        onConnect={() => {
          closeMenu();
          setDialogOpen(true);
        }}
      />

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
                <Link aria-current={!kind ? "page" : undefined} href={libraryLink()}>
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
                  <h1>팀 문서에서 무엇을 찾을까요?</h1>
                  <p id="search-guide">파일명이나 주제어를 입력하면 파일 목록을, 내용을 물으면 원문 구절과 출처를 보여드려요.</p>
                </div>
                <FolderArt />
              </section>
              <SearchComposer
                key={query}
                initial={query}
                onSearch={doSearch}
                inputRef={searchBox}
              />
              <div className="suggestions" role="group" aria-label="검색 예시">
                {suggestions.map(({ label, queries }) => (
                  <div className="suggestion-row" key={label} role="group" aria-label={label}>
                    <span>{label}</span>
                    <div className="suggestion-examples">
                      {queries.map((text) => (
                        <button key={text} onClick={() => doSearch(text)}>
                          {text}
                          <ArrowUpRight size={12} aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {session && (!library && isContentQuestion(query) ? (
            <ExcerptsSection
              key={JSON.stringify([query, session.mode])}
              query={query}
              mode={session.mode}
            />
          ) : (
            <FilesSection
              key={JSON.stringify([query, library, kind, session.mode])}
              query={query}
              library={library}
              kind={kind}
              mode={session.mode}
            />
          ))}
        </main>
      </div>

      <ConnectionDialog
        session={session}
        dialogRef={drawer}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
