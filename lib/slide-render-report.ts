// Runs inside Chromium after the shared slide canvas, Mermaid, fonts and media
// settle. Keep this function self-contained so Playwright can serialize it.
export function collectSlideRenderReport() {
  const canvas = document.querySelector<HTMLElement>(".slide-canvas-layout")!;
  const origin = canvas.getBoundingClientRect();
  const rect = (value: DOMRect) => ({
    x: Math.round((value.left - origin.left) * 100) / 100,
    y: Math.round((value.top - origin.top) * 100) / 100,
    w: Math.round(value.width * 100) / 100,
    h: Math.round(value.height * 100) / 100,
  });
  type Rect = ReturnType<typeof rect>;
  const intersects = (a: Rect, b: Rect) =>
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;
  const outside = (r: Rect) => r.x < -1 || r.y < -1 || r.x + r.w > 1281 || r.y + r.h > 721;
  const nodes = Array.from(canvas.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,h6,p,li,pre,td,th,img,video,.slide-canvas-header,.slide-canvas-footer",
  )).filter((node) => !node.closest("svg") && !node.parentElement?.closest("pre"));
  const elements = nodes.flatMap((node, index) => {
    const media = node.matches("img,video");
    const diagram = node.matches("pre.mermaid");
    const fragments: Rect[] = [];
    if (media || diagram) {
      fragments.push(rect(node.getBoundingClientRect()));
    } else {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        // A list or paragraph can contain other measured blocks. Count once.
        if (!text.textContent?.trim() || text.parentElement?.closest("h1,h2,h3,h4,h5,h6,p,li,pre,td,th,.slide-canvas-header,.slide-canvas-footer") !== node) continue;
        const range = document.createRange();
        range.selectNodeContents(text);
        fragments.push(...Array.from(range.getClientRects()).map(rect));
      }
    }
    if (!fragments.length) return [];
    const bounds = rect(node.getBoundingClientRect());
    return [{
      id: `element-${index}`, kind: media ? "media" : diagram ? "diagram" : "text",
      tag: node.tagName.toLowerCase(), text: (node.textContent ?? "").trim().slice(0, 500),
      bounds, fragments,
      mediaIndex: media ? Number(node.dataset.slideMediaIndex) : undefined,
      layout: media ? node.dataset.mediaLayout : undefined,
      source: media ? node.getAttribute("src") : undefined,
      outOfBounds: fragments.some(outside),
      loadError: node instanceof HTMLImageElement ? !node.complete || node.naturalWidth === 0 :
        node instanceof HTMLVideoElement ? node.readyState < 1 : diagram ? node.dataset.processed !== "true" : false,
    }];
  });
  const overlaps: { first: string; second: string }[] = [];
  for (let i = 0; i < elements.length; i++) {
    for (let j = i + 1; j < elements.length; j++) {
      const a = elements[i], b = elements[j];
      if (a.fragments.some((first) => b.fragments.some((second) => intersects(first, second)))) {
        overlaps.push({ first: a.id, second: b.id });
      }
    }
  }
  return { elements, overlaps, outOfBounds: elements.filter((e) => e.outOfBounds).map((e) => e.id),
    loadErrors: elements.filter((e) => e.loadError).map((e) => e.id) };
}
