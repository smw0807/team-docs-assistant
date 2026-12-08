# 변경 검증

저장소 루트에서 Node.js 20.19 이상과 npm을 사용한다. 새 체크아웃에서는 `npm ci`로 의존성을 설치한다.

## 자동 검사

| 변경 범위 | 실행 명령 | 확인 대상 |
| --- | --- | --- |
| 문서 | `git diff --check`와 변경 문서의 상대 링크 확인 | 공백 오류, 경로·파일명 오기, 문서에 적힌 명령과 실제 npm 스크립트의 일치 |
| 검색·형식·미리보기 | `npm test -- tests/drive-formats.test.ts tests/google-integration.test.ts` | Drive 검색 조건, 페이지 이동, Markdown 판별, PDF 내보내기, 파일 접근 범위 |
| 내용 질문·원문 발췌 | `npm test -- tests/excerpts.test.ts tests/excerpt-api.test.ts tests/google-excerpt-source.test.ts` | 한국어 질문 판별, 표·문단의 인용과 위치, 권한 재검사, 색인에서 빠진 파일, 빈 결과와 부분 검색, 실제 PDF의 텍스트 추출 |
| 출처 링크·강조 | `npm test -- tests/excerpt-anchor.test.ts tests/markdown-highlight.test.ts tests/sheet-excerpt-preview.test.ts tests/pdf-excerpt-position.test.ts` | 링크 복원, 중복 문구·서식·줄바꿈의 원문 범위, 실제 행과 셀 좌표, PDF 글자 위치, 변경된 원문의 처리 |
| Google 문서 편집 | `npm test -- tests/google-integration.test.ts` | 편집한 버전, 보호 문단, 이모지를 포함한 문단의 수정 범위 |
| 데모·저장 API | `npm test -- tests/demo-save.test.ts` | 같은 버전의 동시 저장, 쿠키별 격리, 데모와 Google의 출처 검사 |

코드를 변경한 뒤에는 아래 순서로 전체 검사를 실행한다. 타입 검사는 Next.js 라우트 타입을 생성한 뒤 TypeScript를 검사한다. Vitest는 Google 응답을 모의하므로 계정 연결 없이 실행할 수 있다.

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## 브라우저에서 확인할 동작

`npm run dev`로 서버를 시작하고 [로컬 앱](http://localhost:3005)을 연다. 다음 시나리오는 Google에 연결하지 않은 데모 세션에서 재현할 수 있다.

1. **검색과 Markdown** — `release-checklist.md`를 검색해 결과를 연다. ‘릴리스 체크리스트’ 제목 아래에 ‘확인 담당자’ 표가 표시된다.
2. **형식별 열람** — 라이브러리에서 스프레드시트 탭을 선택해 ‘팀 교육 일정표’를 연다. PDF 미리보기가 표시되고 편집 버튼은 없다.
3. **저장 충돌** — 같은 브라우저의 두 탭에서 ‘브랜드 디자인 가이드’ 편집 화면을 먼저 연다. 같은 문단에 서로 다른 문구를 입력하고 차례로 저장한다. 첫 탭은 저장에 성공하고 두 번째 탭은 충돌 안내와 입력한 초안을 보여준다. 두 번째 탭에서 ‘최신 버전 불러오기’를 누르고 확인하면 첫 탭의 문구가 보인다.
4. **데모 격리** — 별도 브라우저 프로필에서 같은 샘플을 연다. 앞서 수정한 문단에 샘플 원문이 표시된다.
5. **출처 이동** — 추천 질문 ‘문구 검토 담당자를 알려줘’를 누르고 `release-checklist.md`의 위치 링크를 연다. Viewer에서 ‘문구 검토 | 제품팀’ 행이 강조되는지, 새로고침해도 같은 행으로 이동하는지 확인한다. 뒤로 가서 파일명을 눌러도 첫 발췌로 이동한다. ‘마크다운 오로라빙하에 대해 알려줘’로 바꾸면 관련 구절을 찾지 못했다는 안내가 표시된다.
6. **다른 형식의 출처** — ‘PDF에서 검색 경험 개선에 대해 알려줘’의 위치 링크를 누르면 로드맵 PDF의 해당 쪽에서 구절이 강조된다. Google에 연결한 계정에서는 첫 시트의 행 번호와 셀 내용이 검색 결과에 표시된 출처와 일치하는지 확인한다. 문서 라이브러리의 일반 파일 링크로 들어가면 기본 미리보기가 표시된다.

OAuth나 Drive 권한을 변경한 경우에는 [연결 설정](../README.md)을 적용한 테스트 계정으로 로그인부터 로그아웃까지 확인한다. 공유 드라이브의 읽기 전용 문서와 편집용 테스트 문서를 각각 열어 권한에 맞는 동작을 확인한다. 실제 계정으로 확인한 결과와 모의 테스트 결과를 완료 보고에서 구분한다.
