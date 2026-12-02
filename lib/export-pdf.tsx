"use client";

import { createRoot } from "react-dom/client";
import { SlideContent } from "@/components/SlideContent";
import { parseDeckMarkdown, renderSlides, slideThemeClasses } from "@/lib/markdown";

// Widescreen slide size: 13 1/3 × 7.5 inches, at 96 CSS pixels per inch.
const slideWidth = 1280;
const slideHeight = 720;
let cleanupPreviousExport: (() => void) | undefined;

export async function exportDeckPdf(markdown: string, title: string) {
  cleanupPreviousExport?.();
  const frame = document.createElement("iframe");
  frame.title = "PDF export";
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${slideWidth}px;height:${slideHeight}px;border:0;`;
  document.body.append(frame);

  const printWindow = frame.contentWindow;
  const printDocument = frame.contentDocument;
  if (!printWindow || !printDocument) {
    frame.remove();
    throw new Error("Could not create print document");
  }

  printDocument.open();
  printDocument.write("<!doctype html><html><head></head><body></body></html>");
  printDocument.close();
  const root = createRoot(printDocument.body);
  let cleanedUp = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  function cleanup() {
    if (cleanedUp) return;
    cleanedUp = true;
    clearTimeout(timeout);
    root.unmount();
    frame.remove();
    if (cleanupPreviousExport === cleanup) cleanupPreviousExport = undefined;
  }
  cleanupPreviousExport = cleanup;

  try {
    printDocument.title = title.trim() || "Slides";
    printDocument.documentElement.lang = document.documentElement.lang;
    const stylesheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((source) => {
      const copy = source.cloneNode(true) as HTMLLinkElement | HTMLStyleElement;
      const loaded = copy instanceof HTMLLinkElement
        ? new Promise<void>((resolve, reject) => {
            copy.onload = () => resolve();
            copy.onerror = () => reject(new Error("Could not load slide styles"));
          })
        : Promise.resolve();
      printDocument.head.append(copy);
      return loaded;
    });

    const style = printDocument.createElement("style");
    style.textContent = `
      @page { size: ${slideWidth}px ${slideHeight}px; margin: 0; }
      html, body { margin: 0; padding: 0; width: ${slideWidth}px; background: white; }
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      .pdf-slide {
        position: relative; width: ${slideWidth}px; height: ${slideHeight}px;
        overflow: hidden; break-inside: avoid; break-after: page;
      }
      .pdf-slide:last-child { break-after: auto; }
      .pdf-slide > .slide-content {
        display: flex; height: 100%; flex-direction: column; justify-content: center;
        padding: 64px 56px; overflow: hidden;
      }
      .pdf-slide .pdf-header, .pdf-slide .pdf-footer {
        position: absolute; left: 56px; right: 56px; z-index: 10;
        overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
        font-size: 14px; font-weight: 600; opacity: .6;
      }
      .pdf-header { top: 16px; }
      .pdf-footer { bottom: 16px; }
    `;
    printDocument.head.append(style);

    const { settings } = parseDeckMarkdown(markdown);
    const theme = slideThemeClasses(settings.theme);
    const slides = renderSlides(markdown);
    const ready: Promise<void>[] = [];
    root.render(<>{slides.map((slide) => {
      let onReady!: () => void;
      ready.push(new Promise<void>((resolve) => { onReady = resolve; }));
      return (
        <section className={`pdf-slide ${theme.slide}`} key={slide.index}>
          {settings.header ? <div className="pdf-header">{settings.header}</div> : null}
          <SlideContent className="slide-content" html={slide.html} onReady={onReady} />
          {settings.footer ? <div className="pdf-footer">{settings.footer}</div> : null}
        </section>
      );
    })}</>);

    const prepare = async () => {
      await Promise.all([...stylesheets, ...ready]);
      await printDocument.fonts.ready;
      await Promise.all(Array.from(printDocument.images).map(async (image) => {
        await image.decode();
      }));
      // Allow layout and SVG sizing to settle before opening the print dialog.
      await new Promise<void>((resolve) => printWindow.requestAnimationFrame(() => {
        printWindow.requestAnimationFrame(() => resolve());
      }));
    };

    await Promise.race([
      prepare(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error("PDF preparation timed out")), 45_000);
      }),
    ]);
    clearTimeout(timeout);
    printWindow.addEventListener("afterprint", () => setTimeout(cleanup, 0), { once: true });
    // Keep the document mounted for browsers whose print dialog is asynchronous.
    // A subsequent export or page navigation also releases this isolated frame.
    printWindow.focus();
    printWindow.print();
  } catch (error) {
    cleanup();
    throw error;
  }
}
