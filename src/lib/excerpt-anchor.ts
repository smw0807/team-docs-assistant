import type { ExcerptAnchor } from "./types";

/**
 * 발췌 당시와 현재의 UTF-16 텍스트를 비교할 짧은 FNV-1a 체크섬을 구한다.
 * @example const digest = excerptDigest("문구 검토");
 */
export const excerptDigest = (text: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

/**
 * 뷰어 링크의 프래그먼트에 원문 구간과 체크섬을 기록한다.
 * @example const href = excerptHref(file.id, excerpt.anchor);
 */
export const excerptHref = (fileId: string, { section, start, end, digest }: ExcerptAnchor): string =>
  `/documents/${encodeURIComponent(fileId)}#excerpt=${section}.${start}.${end}.${digest}`;

/**
 * 발췌 링크의 음이 아닌 구간 좌표를 읽는다. 일반 링크나 잘못된 위치는 null을 반환한다.
 * @example const anchor = parseExcerptHash(window.location.hash);
 */
export const parseExcerptHash = (hash: string): ExcerptAnchor | null => {
  const match = /^#excerpt=(\d{1,16})\.(\d{1,16})\.(\d{1,16})\.([a-f0-9]{8})$/u.exec(hash);
  if (!match) return null;
  const [section, start, end] = match.slice(1, 4).map(Number);
  if (![section, start, end].every(Number.isSafeInteger) || start >= end) return null;
  return { section, start, end, digest: match[4] };
};

/**
 * 선택한 구역의 현재 원문이 링크의 UTF-16 범위 및 체크섬과 일치하는지 확인한다.
 * @example const matched = matchesExcerptAnchor(sections[anchor.section].text, anchor);
 */
export const matchesExcerptAnchor = (text: string, { start, end, digest }: ExcerptAnchor): boolean =>
  Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
  start >= 0 && start < end && end <= text.length && excerptDigest(text.slice(start, end)) === digest;
