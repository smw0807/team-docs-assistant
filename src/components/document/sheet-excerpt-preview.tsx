import { useEffect, useMemo, useRef, useState } from "react";
import type { TextPreview } from "@/lib/text-preview";
import type { ExcerptAnchor } from "@/lib/types";
import { focusExcerpt } from "./focus-excerpt";
import { findSheetExcerpt } from "./sheet-excerpt-range";

const rowsPerPage = 40;

/** 첫 시트의 원래 행 번호와 셀 구분을 유지하며 발췌된 셀을 표시한다. */
export const SheetExcerptPreview = ({ sheet, anchor }: {
  sheet: Extract<TextPreview, { kind: "sheet" }>;
  anchor: ExcerptAnchor;
}) => {
  const target = useMemo(() => findSheetExcerpt(sheet, anchor), [sheet, anchor]);
  const [page, setPage] = useState(() => Math.floor((target?.rowIndex ?? 0) / rowsPerPage));
  const targetRow = useRef<HTMLTableRowElement>(null);
  const firstRow = page * rowsPerPage;
  const lastRow = Math.min(firstRow + rowsPerPage, sheet.rows.length);

  useEffect(() => {
    if (targetRow.current) focusExcerpt(targetRow.current.querySelector("mark") ?? targetRow.current);
  }, [target, page]);

  return <>
    {!target && <p className="doc-source-notice" role="status">현재 문서에서 발췌 위치를 찾을 수 없습니다.</p>}
    {sheet.rows.length > rowsPerPage && (
      <nav className="doc-sheet-pages" aria-label="시트 행 탐색">
        <button className="doc-button" disabled={!page} onClick={() => setPage(page - 1)}>이전 행</button>
        <span aria-live="polite">{firstRow + 1}–{lastRow}행 / 총 {sheet.rows.length}행</span>
        <button className="doc-button" disabled={lastRow === sheet.rows.length} onClick={() => setPage(page + 1)}>다음 행</button>
      </nav>
    )}
    <div className="doc-table-scroll">
      <table className="doc-sheet-source" aria-label="첫 번째 시트 원문">
        <tbody>
          {sheet.rows.slice(firstRow, lastRow).map((row, index) => {
            const rowIndex = firstRow + index;
            const selected = target?.rowIndex === rowIndex;
            const Cell = sheet.headerIndex === rowIndex ? "th" : "td";
            return <tr key={rowIndex} className={selected ? "doc-sheet-selected" : undefined}
              ref={selected ? targetRow : undefined} tabIndex={selected ? -1 : undefined}>
              <th scope="row" className="doc-row-number" aria-label={`${rowIndex + 1}행`}>{rowIndex + 1}</th>
              {row.map((cell, column) => {
                const range = selected && target.ranges[column];
                return <Cell key={column} scope={Cell === "th" ? "col" : undefined}>
                  {range ? <>{cell.slice(0, range.start)}<mark className="excerpt-highlight" tabIndex={-1}>{cell.slice(range.start, range.end)}</mark>{cell.slice(range.end)}</> : cell}
                </Cell>;
              })}
            </tr>;
          })}
        </tbody>
      </table>
    </div>
  </>;
};
