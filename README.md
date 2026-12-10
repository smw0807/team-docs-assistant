# Folio · 팀 문서 어시스턴트

Next.js로 만든 팀 공유 드라이브 검색 앱입니다. 팀원이 한국어로 문서를 찾고, 검색 결과에서 Google 문서, PDF, Google 스프레드시트, Markdown을 열고, 편집 권한이 있는 Google 문서의 본문을 수정할 수 있습니다.

개발 작업은 [AGENTS.md](AGENTS.md)에서 시작합니다. 기능별 인수 기준, 코딩 규칙, 구조와 검증 방법을 안내합니다.

## 검색과 문서 상세보기

데모 공간에서 같은 ‘온보딩’ 주제로 두 가지 검색을 해 볼 수 있습니다.

### 파일 검색

**온보딩 문서 찾아줘**를 선택하면 파일명이나 본문에 ‘온보딩’이 들어간 **제품팀 주간 회의록**과 **팀 온보딩 가이드**가 목록에 표시됩니다. 파일명을 누르면 문서가 열립니다.

![온보딩 파일 검색 결과에 표시된 두 Google 문서와 각 문서의 수정자 및 최근 수정일](docs/screenshots/file-search.png)

### 본문 발췌

**온보딩 내용을 보여줘**를 선택하면 두 문서에서 ‘온보딩’이 쓰인 문단을 바로 읽을 수 있습니다. 각 구절 위에는 원문 위치를 여는 링크가 있습니다.

![제품팀 주간 회의록의 1번째 문단과 팀 온보딩 가이드의 7번째 문단을 출처 링크와 함께 보여주는 본문 발췌 결과](docs/screenshots/excerpt-search.png)

### 문서 상세보기

발췌 결과에서 **첫 주 마무리 · 7번째 문단**을 누르면 **팀 온보딩 가이드**가 열립니다. 문서 본문에서 첫 주에 발견한 질문을 온보딩 회고에 남기라는 문단이 노란색으로 강조됩니다.

![팀 온보딩 가이드 상세보기에서 ‘첫 주 마무리’ 아래의 발췌 문단이 노란색으로 강조된 화면](docs/screenshots/document-detail.png)

## 로컬 실행

Node.js 20.19 이상과 npm을 사용합니다.

```sh
npm ci
npm run dev
```

브라우저에서 [로컬 앱](http://localhost:3005)을 엽니다. Google 연결 전에는 샘플 파일 11개를 검색하고, 샘플 Google 문서의 본문을 편집할 수 있습니다. 샘플의 변경 사항은 브라우저 쿠키로 구분해 실행 중인 서버의 임시 디렉터리에 저장합니다. 호스트가 바뀌거나 임시 저장소를 지우면 샘플 수정 기록이 초기화될 수 있습니다.

## 팀 공유 드라이브 연결

1. Google Cloud 프로젝트에서 **Google Drive API**와 **Google Docs API**를 활성화합니다.
2. Google Auth Platform에서 앱의 대상 사용자를 지정합니다. 테스트 상태의 외부 앱은 사용할 계정을 테스트 사용자로 등록합니다. 앱은 파일 목록·미리보기에 `drive.readonly`, 본문 저장에 `documents`, 로그인 계정 표시에 `openid`와 `email` 범위를 사용합니다. 외부 공개 시에는 제한된 범위에 대한 Google 검토가 필요할 수 있습니다. [Google OAuth 범위 안내](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
3. OAuth 클라이언트 유형을 **웹 애플리케이션**으로 선택합니다. 승인된 리디렉션 URI에 `http://localhost:3005/api/auth/callback`을 등록합니다. 다른 포트나 도메인을 사용하면 등록된 URI와 아래 `APP_URL` 모두에 같은 주소를 사용합니다.
4. 프로젝트 루트에서 `cp .env.example .env.local`을 실행하고 아래 값을 입력합니다.

| 환경 변수 | 입력값 |
| --- | --- |
| `APP_URL` | 브라우저에서 사용하는 앱 주소. 기본 개발 주소는 `http://localhost:3005`이며 배포 환경은 HTTPS를 사용합니다. |
| `GOOGLE_CLIENT_ID` | 웹 애플리케이션 OAuth 클라이언트 ID |
| `GOOGLE_CLIENT_SECRET` | 해당 클라이언트의 보안 비밀번호 |
| `GOOGLE_SHARED_DRIVE_ID` | 검색 대상 공유 드라이브의 루트 ID. 드라이브의 최상위 폴더를 열었을 때 URL의 `/folders/` 뒤에 표시됩니다. |
| `SESSION_SECRET` | 32자 이상의 무작위 비밀값. `openssl rand -hex 32`로 생성할 수 있습니다. |

5. 서버를 재시작한 뒤 사이드바의 **Google Drive → Google 계정으로 연결**을 선택합니다. 로그인한 팀원의 접근 권한이 적용됩니다. 각 파일을 열거나 저장할 때 서버가 대상 공유 드라이브 소속과 지원 형식을 다시 확인합니다.

## 검색과 편집

- **검색**은 입력에서 키워드, 파일 형식, 수정 기간을 추출합니다. 예를 들어 “지난주에 수정한 온보딩 문서 찾아줘” 또는 “스프레드시트 보여줘”, “마크다운 파일 찾아줘”를 입력할 수 있습니다. 파일명 전체로도 검색할 수 있습니다. 기간은 서울 시간 기준이며 한 주는 월요일부터 시작합니다. Google Drive가 색인한 파일명과 본문을 검색하며 별도의 모델 키가 필요하지 않습니다. [Drive 검색](https://developers.google.com/workspace/drive/api/guides/search-files)
- **내용 질문**에 “모듈 이수 조건에 대해 알려줘”를 입력하면 관련 구절, 파일명, 원문 위치가 함께 표시됩니다. 위치 링크를 누르면 Viewer가 해당 구절로 이동해 강조하고, 파일명을 누르면 첫 발췌로 이동합니다. Drive에서 한 번에 최대 12개 파일을 확인하며, 스프레드시트는 첫 번째 탭, PDF는 텍스트가 있는 페이지에서 발췌합니다. 데모에서는 ‘문구 검토 담당자를 알려줘’로 시험할 수 있습니다.
- **Viewer**는 Google 문서와 스프레드시트를 PDF로 내보내 표시하고, 업로드된 PDF는 그대로 엽니다. Markdown은 제목, 표, 목록, 코드 블록을 읽기 화면으로 표시합니다. Google 정책상 내보내기가 제한된 경우 원본 링크로 열 수 있습니다. [Drive 다운로드 및 내보내기](https://developers.google.com/workspace/drive/api/guides/manage-downloads)
- **Editor**는 변경된 문단의 텍스트를 원본 Google 문서에 저장합니다. 표, 삽입 개체, 복합 서식, 제안 사항이 있는 문단은 Google 원본에서 편집할 수 있습니다. 다른 팀원이 먼저 저장하면 앱은 초안을 유지하고 최신 버전을 불러오는 선택지를 보여줍니다. [Docs 버전 제어](https://developers.google.com/workspace/docs/api/reference/rest/v1/documents/batchUpdate)
- **세션**은 암호화된 HttpOnly 쿠키를 사용합니다. Google API 호출과 토큰 갱신은 서버에서 처리합니다.

## 검증과 프로덕션 실행

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

프로덕션에서도 같은 환경 변수를 설정하고 배포 주소의 `/api/auth/callback`을 OAuth 리디렉션 URI로 등록합니다.
