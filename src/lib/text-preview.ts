/** Drive 내보내기에서 읽는 문서 원문 또는 첫 시트의 셀과 검색 대상 행의 원래 인덱스. */
export type TextPreview =
  | { kind: "doc"; text: string }
  | { kind: "sheet"; rows: string[][]; sectionRows: number[]; headerIndex: number };
