import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import type { TextPreview } from "@/lib/text-preview";
import type { ExcerptAnchor } from "@/lib/types";

/**
 * 검색 시 합친 셀의 탭 구분자를 고려해 원래 행과 각 셀 안의 강조 범위를 복원한다.
 * @example const target = findSheetExcerpt(sheet, anchor); // 변경된 행은 null
 */
export const findSheetExcerpt = (sheet: Extract<TextPreview, { kind: "sheet" }>, anchor: ExcerptAnchor) => {
  const rowIndex = sheet.sectionRows[anchor.section];
  const row = sheet.rows[rowIndex];
  if (!row || !matchesExcerptAnchor(row.join("\t"), anchor)) return null;

  let cursor = 0;
  const ranges = row.map(cell => {
    const start = Math.max(0, anchor.start - cursor);
    const end = Math.min(cell.length, anchor.end - cursor);
    cursor += cell.length + 1;
    return start < end ? { start, end } : null;
  });
  return { rowIndex, ranges };
};
