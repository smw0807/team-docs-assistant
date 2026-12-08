import { matchesExcerptAnchor } from "@/lib/excerpt-anchor";
import { maxPdfBytes, maxPdfCharacters, maxPdfPages, normalizePdfSpaces, pdfPageText, pdfSelectionSpans } from "@/lib/pdf-page-text";
import type { ExcerptAnchor } from "@/lib/types";

/**
 * 검색 때 센 비어 있지 않은 쪽을 다시 찾아 원본 페이지에 인용한 문자만 표시한다.
 * @example const pageNumber = await renderPdfExcerpt(container, source, anchor, controller.signal);
 */
export const renderPdfExcerpt = async (
  host: HTMLElement, source: string, anchor: ExcerptAnchor, signal: AbortSignal,
): Promise<number | null> => {
  const { getDocument, TextLayer } = await import("unpdf/pdfjs");
  const response = await fetch(source, { signal });
  if (!response.ok || Number(response.headers.get("Content-Length")) > maxPdfBytes) return null;
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.byteLength > maxPdfBytes) return null;
  signal.throwIfAborted();
  const loading = getDocument({ data, useSystemFonts: false, isEvalSupported: false, verbosity: 0 });
  const cancel = () => { void loading.destroy().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages > maxPdfPages) return null;
    let section = 0;
    let characters = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      signal.throwIfAborted();
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      characters += content.items.reduce((sum, item) => sum + ("str" in item ? item.str.length + 1 : 0), 0);
      if (characters > maxPdfCharacters) return null;
      const pageText = pdfPageText(content.items);
      if (!pageText.text || section++ !== anchor.section) {
        page.cleanup();
        continue;
      }
      if (!matchesExcerptAnchor(pageText.text, anchor)) return null;

      const viewport = page.getViewport({ scale: 1 });
      const width = host.clientWidth || viewport.width;
      const scale = Math.min(width * Math.min(window.devicePixelRatio, 2) / viewport.width, 2400 / Math.max(viewport.width, viewport.height));
      const pixels = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(pixels.width);
      canvas.height = Math.ceil(pixels.height);
      canvas.setAttribute("aria-hidden", "true");
      const layer = document.createElement("div");
      layer.className = "pdf-excerpt-text";
      const items = content.items.map(item => "str" in item ? { ...item, str: normalizePdfSpaces(item.str) } : item);
      const layout = new TextLayer({ container: layer, textContentSource: { ...content, items }, viewport });
      signal.throwIfAborted();
      host.replaceChildren(canvas, layer);
      const fit = () => layer.style.setProperty("--total-scale-factor", String(host.clientWidth / viewport.width * page.userUnit));
      fit();
      const render = page.render({ canvas, viewport: pixels });
      await Promise.all([render.promise, layout.render()]);
      signal.throwIfAborted();
      for (const span of pdfSelectionSpans(pageText, anchor.start, anchor.end)) {
        const run = layout.textDivs[span.index];
        const node = run?.firstChild;
        if (!node) continue;
        const range = document.createRange();
        range.setStart(node, span.start);
        range.setEnd(node, span.end);
        range.surroundContents(document.createElement("mark"));
      }
      const first = layer.querySelector("mark");
      if (!first) return null;
      first.tabIndex = -1;
      first.setAttribute("aria-label", "발췌 위치 · " + pageText.text.slice(anchor.start, anchor.end));
      // 캔버스와 투명한 텍스트 레이어를 같은 비율로 줄여 화면 너비가 바뀌어도 강조 위치를 유지한다.
      const observer = new ResizeObserver(fit);
      observer.observe(host);
      signal.addEventListener("abort", () => observer.disconnect(), { once: true });
      return number;
    }
    return null;
  } finally {
    signal.removeEventListener("abort", cancel);
    await loading.destroy();
  }
};
