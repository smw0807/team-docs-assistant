import { useSyncExternalStore } from "react";

/**
 * 같은 문서 안에서 해시 링크를 선택하거나 브라우저 이력을 이동하면 위치를 다시 읽는다.
 * @example const unsubscribe = subscribeHash(onLocationChange);
 */
const subscribeHash = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
};

/**
 * 주소의 발췌 위치는 브라우저에서만 읽는다. 서버 렌더링 시 일반 문서 화면으로 시작한다.
 * @example const hash = useExcerptHash();
 */
export const useExcerptHash = () => useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
