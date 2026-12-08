/**
 * 비동기로 표시된 발췌 구절을 화면 중앙에 놓고 키보드 탐색도 그 위치에서 이어간다.
 * @example focusExcerpt(markElement); // tabIndex가 -1인 강조 요소
 */
export const focusExcerpt = (element: HTMLElement) => {
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
};
