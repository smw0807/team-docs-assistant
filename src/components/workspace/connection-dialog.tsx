import type { RefObject } from "react";
import { ArrowRight, X } from "lucide-react";
import { DriveMark } from "@/components/marks/drive-mark";
import type { Session } from "./workspace-api";

type ConnectionDialogProps = {
  session: Session | null;
  dialogRef: RefObject<HTMLDialogElement | null>;
  onClose: () => void;
};

export function ConnectionDialog({ session, dialogRef, onClose }: ConnectionDialogProps) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="connection-title"
      className="connection-dialog"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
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
            onClick={onClose}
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
              onClick={onClose}
            >
              확인
            </button>
          </>
        )}
      </div>
    </dialog>
  );
}
