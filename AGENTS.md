# Folio 에이전트 작업 가이드

Folio는 팀원이 한국어로 공유 드라이브를 검색하고, 파일을 열람하고, 편집 권한이 있는 Google 문서의 문단을 수정하는 앱이다. 이 지침은 저장소 전체에 적용한다.

## 작업 순서

1. 사용자 요청과 관련된 [요구사항과 인수 기준](docs/requirements.md)을 찾는다. 동작을 바꾸는 요청이면 어떤 입력에서 어떤 결과가 달라져야 하는지 먼저 정한다.
2. [구조와 데이터 흐름](docs/architecture.md)에서 변경할 화면, API, 저장소를 찾고 현재 구현과 관련 테스트를 읽는다. 코드를 작성하기 전에 [코딩 규칙](docs/coding-rule.md)과 아래 Next.js 지침을 확인한다.
3. 해당 경로를 수정하고 [검증 가이드](docs/verification.md)에서 변경 범위에 맞는 검사를 실행한다. 버그 수정은 문제가 발생한 입력으로 수정 후 결과를 확인한다.
4. 사용자에게 보이는 동작이 바뀌면 인수 기준을, 모듈 경계나 검증 방법이 바뀌면 해당 문서를 같은 변경에 반영한다. 완료 보고에는 실행한 검사, 결과, 확인이 남은 항목을 적는다.

개발 서버와 Google OAuth 설정은 [README](README.md)를 따른다. 의존성 버전과 실행 명령은 [package.json](package.json)에서 확인한다.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
