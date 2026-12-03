"use client";

import { useEffect, useRef, useState } from "react";
import { SlideContent } from "@/components/SlideContent";
import type { SlideDeckSettings } from "@/lib/markdown";

type SlideCanvasProps = {
  editableMedia?: boolean;
  html: string;
  onReady?: () => void;
  settings: SlideDeckSettings;
};

// Both editor and presentation render the same slide, then scale the whole canvas.
// Text wrapping, SVGs, and authored pixel dimensions stay independent of viewport size.
export function SlideCanvas({ editableMedia = false, html, onReady, settings }: SlideCanvasProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.min(entry.contentRect.width / 1280, entry.contentRect.height / 720));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="slide-canvas" ref={ref}>
      {scale > 0 ? (
        <div className="slide-canvas-layout" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
          {settings.header ? <div className="slide-canvas-header">{settings.header}</div> : null}
          <SlideContent
            className={`slide-content slide-canvas-content ${editableMedia ? "slide-content-editable" : ""}`}
            html={html}
            onReady={onReady}
          />
          {settings.footer ? <div className="slide-canvas-footer">{settings.footer}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
