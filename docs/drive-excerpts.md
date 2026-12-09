# Google Drive에서 본문 구절을 발췌하는 방법

Folio에서 “모듈 이수 조건에 대해 알려줘”라고 물으면, 서버는 **Google Drive API v3로 후보 파일을 찾고 원문을 읽는다.** 어떤 구절을 보여줄지는 Folio가 정한다. 질문의 단어를 본문·소제목·표 머리글과 대조해 원문의 연속된 구간을 인용하고, 그 위치를 함께 표시한다.

## 1. 질문으로 후보 파일 찾기

브라우저는 내용 질문을 Folio의 `GET /api/excerpts?q=…`로 보낸다. 서버는 예시 질문에서 `모듈`, `이수`, `조건`을 추출한다. “지난주”, “PDF” 같은 표현이 있으면 수정 기간과 파일 형식도 검색 조건에 넣는다. Google 연결 시에는 서버가 팀원의 OAuth 토큰과 `drive.readonly` 범위로 Drive를 조회한다. 데모에서는 샘플 파일을 읽는다. [질문 해석](../src/lib/search.ts) · [발췌 API](../src/app/api/excerpts/route.ts)

1. **색인 검색.** 서버는 `files.list`(`GET /drive/v3/files`)에 `corpora=drive`와 설정된 공유 드라이브의 `driveId`를 전달한다. `q`에는 `trashed = false`, 파일 형식, 요청한 수정 기간을 적용한다. 예를 들어 `(name contains '모듈' or fullText contains '모듈')`처럼 각 단어를 파일명과 Drive 색인에서 찾고, 단어별 조건을 `or`로 묶는다. 이 응답에서 사용하는 값은 파일 ID와 이름 같은 메타데이터다. [Google files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list)
2. **최근 파일로 보완.** 같은 형식·기간에서 키워드 조건을 빼고 `orderBy=modifiedTime desc`로 조회한다. 색인에서 빠진 파일도 원문을 검사할 기회를 주기 위해서다. 색인 검색 결과를 우선하고 파일 ID 중복을 제거해, 질문 한 번에 최대 **12개 파일**의 본문을 확인한다. [후보 선택 코드](../src/lib/google/drive.ts)

## 2. 권한 확인 후 형식별 원문 읽기

서버는 각 후보의 본문을 요청하기 직전에 `files.get`(`GET /drive/v3/files/{fileId}?supportsAllDrives=true`)으로 메타데이터를 다시 읽는다. 지정한 드라이브에 속하고 휴지통 밖에 있는 지원 형식이며 `capabilities.canDownload`가 참일 때 본문을 읽는다. 따라서 읽기 전용 파일도 다운로드가 허용되면 발췌할 수 있다. [파일 권한 검사와 원문 읽기](../src/lib/google/excerpt-source.ts) · [Google files.get](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/get)

Google 문서와 스프레드시트는 `files.export`로 텍스트를 내보낸다. 업로드된 Markdown과 PDF는 `files.get`에 `alt=media`를 지정해 원본을 받는다. 아래 요청은 모두 `GET`이며 기본 주소는 `https://www.googleapis.com/drive/v3`이다. [Google files.export](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/export) · [Google 내보내기 형식](https://developers.google.com/workspace/drive/api/guides/ref-export-formats)

| 파일 형식 | 원문을 받는 Drive 요청 | Folio가 인용하는 단위와 출처 |
| --- | --- | --- |
| Google 문서 | `/files/{fileId}/export?mimeType=text/plain` | 일반 텍스트로 내보낸 본문의 구절과 줄 번호 |
| Google 스프레드시트 | `/files/{fileId}/export?mimeType=text/csv` | 첫 번째 시트의 CSV를 행과 셀로 읽는다. 같은 행의 셀을 탭으로 이어 인용하고, 빈 행을 포함해 센 원래 행 번호를 표시한다. |
| Markdown | `/files/{fileId}?alt=media&supportsAllDrives=true` | UTF-8 원문에서 본문 줄이나 표의 데이터 행을 인용한다. 줄 번호와, 있으면 가장 가까운 소제목을 표시한다. |
| PDF | `/files/{fileId}?alt=media&supportsAllDrives=true` | 원본 PDF를 받아 서버에서 `unpdf`로 각 쪽의 텍스트 레이어를 읽고 쪽수를 표시한다. 이미지만 있는 쪽은 건너뛴다. |

파일 하나의 처리 한도는 Google 문서·Markdown·CSV가 각각 2 MiB이며, CSV는 최대 10,000행이다. PDF는 8 MiB, 100쪽, 추출 텍스트 100만 자까지 처리한다. 한도를 넘은 파일은 건너뛴다. [텍스트·시트 한도](../src/lib/google/excerpt-source.ts) · [PDF 추출](../src/lib/pdf-excerpt-source.ts) · [PDF 한도](../src/lib/pdf-page-text.ts)

## 3. 구절 선택과 출처 확인

예시 질문의 세 단어 중 적어도 두 단어가 일치해야 하며, 그중 한 단어 이상은 본문이나 주변 문맥(소제목·표 머리글)에 있어야 한다. 파일명은 보조 단서로 쓴다. 더 많은 단어가 일치할수록 점수가 높고, 본문에서 직접 찾은 단어에 소제목·표 머리글에서 찾은 단어보다 높은 가중치를 준다. Folio는 긴 줄을 문장·절·단어 경계에서 나누고 같은 파일의 중복 구절을 제거한다. 각 파일의 최고 점수로 순위를 매겨 **최대 5개 파일에서 파일당 3개 구절**을 반환한다. [구절 선택 코드](../src/lib/excerpts.ts)

예를 들어 테스트의 `handbook.md`에는 ‘모듈별 이수 조건’이라는 소제목 아래에 실습 완료 기준을 적은 표가 있다. 질문의 세 단어가 소제목에 있으므로, Folio는 5번째 줄의 원문 `| 실습 | 결과물을 제출합니다. |`을 인용한다. 화면에 표시되는 출처는 **handbook.md → 모듈별 이수 조건 · 5번째 줄**이다. 이 사례에서는 Drive 색인 검색 결과가 비어 있어도 최근 파일 목록에서 문서를 찾아 발췌한다. [예시를 재현하는 API 테스트](../tests/excerpt-api.test.ts)

각 구절에는 인용문(`text`), 사람이 읽는 위치(`location`), 원문 좌표(`anchor`)가 있다. 위치 링크는 섹션 번호, 섹션 안의 UTF-16 시작·끝 위치, 인용문의 체크섬을 담는다. 링크를 열면 뷰어가 현재 원문에서 해당 범위를 확인해 강조한다. 검색 후 수정으로 구절이 바뀌었거나 이동했다면 해당 위치를 찾을 수 없다고 안내한다. [출처 링크와 체크섬](../src/lib/excerpt-anchor.ts)

관련 구절이 없으면 응답의 `sources`는 빈 배열이다. 후보 수 제한, 다운로드 제한, 파일 크기 초과 등으로 일부 파일을 확인하지 못하면 `partial: true`를 함께 보내며, 화면은 읽을 수 있었던 범위의 결과임을 표시한다. 발췌 응답에는 `Cache-Control: private, no-store`를 적용한다. [응답 처리](../src/app/api/excerpts/route.ts) · [결과 화면](../src/components/workspace/excerpts-section.tsx)
