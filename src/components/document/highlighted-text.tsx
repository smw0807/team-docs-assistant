import { useEffect, useRef } from "react";
import { focusExcerpt } from "./focus-excerpt";

/** 검증된 원문 범위를 강조하고 렌더링이 끝나면 선택한 구절로 이동한다. */
export const HighlightedText = ({ text, start, end }: { text: string; start: number; end: number }) => {
  const mark = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mark.current) focusExcerpt(mark.current);
  }, [start, end, text]);
  return <>{text.slice(0, start)}<mark ref={mark} tabIndex={-1} className="excerpt-highlight">{text.slice(start, end)}</mark>{text.slice(end)}</>;
};
