"use client";

import { useEffect, useState } from "react";
import { BookOpen, CircleAlert, MessageSquareText, Search } from "lucide-react";
import type { ExcerptSearchResult } from "@/lib/types";
import { ExcerptSource } from "./excerpt-source";
import { readJson, type Session } from "./workspace-api";

type ExcerptState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; result: ExcerptSearchResult };

/** 현재 계정으로 질문을 조회하고 출처별 발췌문이나 검색 상태를 표시한다. */
export const ExcerptsSection = ({ query, mode }: { query: string; mode: Session["mode"] }) => {
  const [state, setState] = useState<ExcerptState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query });
    readJson<ExcerptSearchResult>("/api/excerpts?" + params, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result.mode !== mode) {
          throw new Error("계정 연결 상태가 바뀌었습니다. 페이지를 새로 고쳐 주세요.");
        }
        setState({ status: "ready", result });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: "error",
          message: error instanceof Error && !(error instanceof TypeError)
            ? error.message
            : "문서 내용을 불러오지 못했습니다. 네트워크 연결을 확인해 주세요.",
        });
      });
    return () => controller.abort();
  }, [query, mode, attempt]);

  return (
    <section className="files-section" aria-labelledby="excerpts-heading">
      <div className="chat-query">
        <MessageSquareText size={15} aria-hidden="true" />
        <span>{query}</span>
      </div>
      <div className="list-heading">
        <div className="list-heading-title">
          <BookOpen size={19} aria-hidden="true" />
          <h2 id="excerpts-heading">관련 문서 발췌</h2>
        </div>
      </div>
      {state.status === "loading" && (
        <div role="status" className="data-state">
          <span className="loader" />
          문서에서 질문과 관련된 구절을 찾고 있습니다.
        </div>
      )}
      {state.status === "error" && (
        <div role="alert" className="notice">
          <CircleAlert size={16} aria-hidden="true" />
          {state.message}
          <button
            onClick={() => {
              setState({ status: "loading" });
              setAttempt((previous) => previous + 1);
            }}
          >
            다시 시도
          </button>
        </div>
      )}
      {state.status === "ready" && (
        <div className="excerpt-results">
          {state.result.partial && (
            <div role="status" className="notice">
              <CircleAlert size={16} aria-hidden="true" />
              일부 문서 내용을 확인하지 못해 읽을 수 있었던 범위에서 검색했습니다.
            </div>
          )}
          {state.result.sources.length ? (
            state.result.sources.map((source) => <ExcerptSource key={source.file.id} source={source} />)
          ) : (
            <div role="status" className="data-state">
              <Search size={24} aria-hidden="true" />
              <strong>질문과 관련된 구절을 찾지 못했습니다</strong>
              <span>문서에 쓰인 단어나 표현으로 다시 물어보세요.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
