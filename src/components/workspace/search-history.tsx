import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";

export function SearchHistory({
  storageKey,
  query,
}: {
  storageKey: string;
  query: string;
}) {
  const [history] = useState<string[]>(() => {
    let previous: string[] = [];
    try {
      const stored: unknown = JSON.parse(
        sessionStorage.getItem(storageKey) || "[]",
      );
      if (Array.isArray(stored))
        previous = stored.filter(
          (term): term is string => typeof term === "string",
        );
    } catch {
      /* Search works with session storage disabled. */
    }
    return query
      ? [query, ...previous.filter((term) => term !== query)].slice(0, 5)
      : previous;
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(history));
    } catch {
      /* Storage is optional. */
    }
  }, [storageKey, history]);
  if (!history.length) return null;
  return (
    <>
      <div className="nav-rule" />
      <div className="side-label">최근 검색</div>
      {history.map((term) => (
        <Link
          className="history-item"
          href={"/?q=" + encodeURIComponent(term)}
          key={term}
        >
          <Clock3 size={15} />
          <span>{term}</span>
        </Link>
      ))}
    </>
  );
}
