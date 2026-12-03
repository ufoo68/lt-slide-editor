"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SlideCanvas } from "@/components/SlideCanvas";
import { slideThemeClasses, type SlideDeckSettings } from "@/lib/markdown";

type RenderInput = { html: string; settings: SlideDeckSettings; sequence: number };

declare global {
  interface Window {
    renderAgentSlide?: (input: RenderInput) => void;
  }
}

// The server injects sanitized HTML into an isolated browser context. This page
// never reads a deck or token from a URL, cookie, or public endpoint.
export default function AgentRenderPage() {
  const [input, setInput] = useState<RenderInput | null>(null);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    window.renderAgentSlide = (next) => { ref.current?.removeAttribute("data-agent-ready"); setInput(next); };
    return () => { delete window.renderAgentSlide; };
  }, []);
  // Updating React state here would rewrite dangerouslySetInnerHTML and erase
  // the SVG that Mermaid just inserted into SlideContent.
  const onReady = useCallback(() => {
    ref.current?.setAttribute("data-agent-ready", String(input?.sequence));
  }, [input?.sequence]);
  if (!input) return null;
  return (
    <main
      className={slideThemeClasses(input.settings.theme).slide}
      ref={ref}
      style={{ width: 1280, height: 720, position: "fixed", inset: 0 }}
    >
      <SlideCanvas html={input.html} key={input.sequence} onReady={onReady} settings={input.settings} />
    </main>
  );
}
