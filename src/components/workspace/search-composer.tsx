import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { DriveMark } from "@/components/marks/drive-mark";
import { isContentQuestion } from "@/lib/search";

/** 문서 이름이나 내용 질문을 입력받아 검색으로 보낸다. */
export function SearchComposer({
  initial,
  onSearch,
  inputRef,
}: {
  initial: string;
  onSearch: (value: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const [value, setValue] = useState(initial);
  const query = value.trim();
  const action = query ? (isContentQuestion(query) ? "본문 발췌" : "파일 검색") : "검색";
  useEffect(() => {
    if (window.location.hash === "#search") inputRef.current?.focus();
  }, [inputRef]);
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(value);
      }}
    >
      <textarea
        id="search"
        ref={inputRef}
        rows={2}
        aria-label="문서 검색어"
        aria-describedby="search-guide"
        maxLength={300}
        placeholder="문서 이름이나 궁금한 내용을 입력하세요…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.nativeEvent.isComposing &&
            e.nativeEvent.keyCode !== 229
          ) {
            e.preventDefault();
            onSearch(value);
          }
        }}
      />
      <div className="composer-bottom">
        <span className="search-source">
          <DriveMark />
          공유 드라이브
        </span>
        <button
          type="submit"
          disabled={!query}
          className="send-button"
        >
          {action}
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
