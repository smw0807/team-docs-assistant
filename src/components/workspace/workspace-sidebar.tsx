import Link from "next/link";
import { ChevronRight, Layers2, PanelLeftClose, Sparkles } from "lucide-react";
import { DriveMark } from "@/components/marks/drive-mark";
import { FolioMark } from "@/components/marks/folio-mark";
import { FILE_KIND_LABELS, type FileKind } from "@/lib/types";
import { fileKinds, libraryLink } from "./library-navigation";
import { SearchHistory } from "./search-history";
import type { Session } from "./workspace-api";

type WorkspaceSidebarProps = {
  session: Session | null;
  query: string;
  library: boolean;
  kind?: FileKind;
  inert: boolean;
  onCloseMenu: () => void;
  onCollapse: () => void;
  onConnect: () => void;
};

export function WorkspaceSidebar({
  session, query, library, kind, inert, onCloseMenu, onCollapse, onConnect,
}: WorkspaceSidebarProps) {
  return (
    <aside
      className="sidebar"
      aria-label="워크스페이스 탐색"
      inert={inert}
    >
      <div className="brand-row">
        <Link
          className="wordmark"
          href="/"
          onClick={onCloseMenu}
          aria-label="Folio 홈"
        >
          <FolioMark />
          Folio
        </Link>
        <button
          className="icon-button collapse-button"
          aria-label="사이드바 접기"
          onClick={onCollapse}
        >
          <PanelLeftClose size={17} />
        </button>
      </div>
      <nav className="side-nav" aria-label="주 메뉴" onClick={onCloseMenu}>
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
          href={libraryLink()}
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
        onClick={onConnect}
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
  );
}
