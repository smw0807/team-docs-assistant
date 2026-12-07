import { useEffect } from "react";

const leaveMessage = "저장하지 않은 수정 사항이 있습니다. 이 화면을 떠날까요?";

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const editorUrl = window.location.href;
    const editorState = window.history.state;
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    function onLink(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link || link.target === "_blank" || link.href === editorUrl) return;
      if (!window.confirm(leaveMessage)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    function onHistory(event: PopStateEvent) {
      if (window.location.href !== editorUrl && !window.confirm(leaveMessage)) {
        event.stopImmediatePropagation();
        window.history.pushState(editorState, "", editorUrl);
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onLink, true);
    window.addEventListener("popstate", onHistory, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("popstate", onHistory, true);
    };
  }, [dirty]);
}
