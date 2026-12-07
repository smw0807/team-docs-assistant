# 구조와 데이터 흐름

Folio는 Next.js App Router 앱이다. 브라우저는 같은 앱의 `/api`를 호출한다. 서버는 요청의 세션을 확인해 샘플 저장소 또는 팀원의 Google 계정으로 요청을 보낸다.

| 작업 영역 | 시작할 위치 | 책임 |
| --- | --- | --- |
| 페이지 | [src/app](../src/app) | `/`에서 검색어와 라이브러리 필터를 읽는다. `/documents/[id]`와 `/documents/[id]/edit`은 문서 화면에 보기·편집 모드를 전달한다. |
| 워크스페이스 | [src/components/workspace](../src/components/workspace) | 검색 입력, 라이브러리, 결과 목록, 페이지 추가 로딩, 계정 연결 창 |
| 문서 화면 | [src/components/document](../src/components/document) | 파일 형식별 미리보기, 문단별 초안, 저장과 충돌 처리 |
| HTTP 경계 | [src/app/api](../src/app/api) | 인증, 세션 상태, 파일 목록·메타데이터·미리보기·본문 요청 처리 |
| Google 연동 | [src/lib/google](../src/lib/google) | `session.ts`에서 OAuth와 토큰 갱신, `drive.ts`에서 파일 판별·검색·미리보기, `documents.ts`에서 문단 읽기·저장 |
| 데모 | [src/lib/demo.ts](../src/lib/demo.ts) · [public/samples](../public/samples) | 샘플 검색과 미리보기, 브라우저 쿠키별 문서 버전 저장 |

## 기능을 추적하는 경로

- **검색** — `/?q=…`의 워크스페이스가 `GET /api/files`를 호출한다. 데모와 Drive 모두 `parseSearch`로 키워드·형식·기간을 구한다. Drive는 이를 검색 조건으로 변환하고 다음 페이지가 있으면 `nextPageToken`을 반환한다.
- **미리보기** — 문서 화면이 `GET /api/files/[id]`로 형식과 권한을 읽는다. `/preview`는 PDF 또는 UTF-8 텍스트를 반환한다. 데모 Google 문서의 보기 화면은 `/content`의 문단을 표시한다.
- **저장** — 편집 화면은 `GET /api/files/[id]/content`에서 읽은 버전과 변경한 문단을 같은 경로에 `PATCH`한다. Google은 Docs API에 조건부 쓰기를 요청하고, 데모는 서버 임시 디렉터리에 다음 버전의 스냅샷을 원자적으로 게시한다. 성공 시 화면은 응답의 새 버전을 다음 저장의 기준으로 삼는다.
- **인증** — `/api/auth/login`에서 시작해 `/api/auth/callback`이 OAuth 응답을 확인하고 암호화된 HttpOnly 세션 쿠키를 발급한다. 화면은 `GET /api/session`으로 연결 상태를 확인한다. 환경 변수와 리디렉션 URI는 [README](../README.md)에 정의되어 있다.
