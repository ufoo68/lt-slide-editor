"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { SlideCanvas } from "@/components/SlideCanvas";
import { useLanguage } from "@/lib/i18n";
import { defaultSlideDeckSettings, slideThemeClasses, type SlideDeckSettings } from "@/lib/markdown";

type PublicSlide = {
  index: number;
  html: string;
};

type PublicSlideshowProps = {
  initialActive?: number;
  onClose?: () => void;
  presentationMinutes?: number;
  settings?: SlideDeckSettings;
  title: string;
  updatedAt: string;
  slides: PublicSlide[];
};

function clampSlideIndex(value: number, slideCount: number) {
  return Math.min(Math.max(value, 0), Math.max(slideCount - 1, 0));
}

function formatRemainingTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function PublicSlideshow({
  initialActive = 0,
  onClose,
  presentationMinutes = 5,
  settings = defaultSlideDeckSettings,
  title,
  updatedAt,
  slides,
}: PublicSlideshowProps) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const returnHref = user ? "/dashboard" : "/";
  const returnLabel = user ? t.dashboard : t.backToHome;
  const [active, setActive] = useState(() => clampSlideIndex(initialActive, slides.length));
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mermaidRenderVersion, setMermaidRenderVersion] = useState(0);
  const totalSeconds = Math.max(1, Math.round(presentationMinutes)) * 60;
  const [remainingSeconds, setRemainingSeconds] = useState(totalSeconds);
  const [timerEndsAt, setTimerEndsAt] = useState<number | null>(null);
  const current = slides[Math.min(active, Math.max(slides.length - 1, 0))];
  const themeClasses = slideThemeClasses(settings.theme);
  const timerRunning = timerEndsAt !== null;
  const displayedRemainingSeconds = timerRunning || remainingSeconds === 0 ? remainingSeconds : totalSeconds;
  const progress = useMemo(() => {
    if (!slides.length) {
      return 0;
    }

    return ((active + 1) / slides.length) * 100;
  }, [active, slides.length]);

  const goNext = useCallback(() => {
    setActive((value) => Math.min(slides.length - 1, value + 1));
  }, [slides.length]);

  const goPrevious = useCallback(() => {
    setActive((value) => Math.max(0, value - 1));
  }, []);

  const startTimer = useCallback(() => {
    setRemainingSeconds(totalSeconds);
    setTimerEndsAt(Date.now() + totalSeconds * 1000);
  }, [totalSeconds]);

  const resetTimer = useCallback(() => {
    setTimerEndsAt(null);
    setRemainingSeconds(totalSeconds);
  }, [totalSeconds]);

  const toggleFullscreen = useCallback(async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      return;
    }

    await document.exitFullscreen();
  }, []);

  useEffect(() => {
    if (timerEndsAt === null) {
      return;
    }

    const timerId = window.setInterval(() => {
      const nextRemainingSeconds = Math.max(0, Math.ceil((timerEndsAt - Date.now()) / 1000));
      setRemainingSeconds(nextRemainingSeconds);
      if (nextRemainingSeconds === 0) {
        setTimerEndsAt(null);
      }
    }, 250);

    return () => window.clearInterval(timerId);
  }, [timerEndsAt]);

  const close = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    }
    onClose?.();
  }, [onClose]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && onClose) {
        event.preventDefault();
        close();
        return;
      }
      if (event.key === "ArrowRight" || event.key === "PageDown" || event.key === " ") {
        event.preventDefault();
        goNext();
      }
      if (event.key === "ArrowLeft" || event.key === "PageUp") {
        event.preventDefault();
        goPrevious();
      }
      if (event.key === "Home") {
        event.preventDefault();
        setActive(0);
      }
      if (event.key === "End") {
        event.preventDefault();
        setActive(Math.max(slides.length - 1, 0));
      }
      if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        toggleFullscreen();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [close, goNext, goPrevious, onClose, slides.length, toggleFullscreen]);

  useEffect(() => {
    function onFullscreenChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  if (!current) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-ink px-4 text-white">
        <p className="text-lg font-semibold">{t.noPublicSlides}</p>
        {onClose ? (
          <button className="min-h-11 rounded-md border border-white/20 px-4 text-sm font-semibold" onClick={close} type="button">
            {t.close}
          </button>
        ) : (
          <Link className="flex min-h-11 items-center rounded-md border border-white/20 px-4 text-sm font-semibold" href={returnHref}>
            {returnLabel}
          </Link>
        )}
      </main>
    );
  }

  return (
    <main className={`h-[100dvh] overflow-hidden ${themeClasses.chrome}`}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="shrink-0 flex min-h-12 flex-col gap-2 border-b border-white/10 px-3 py-2 sm:min-h-16 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
          <div className="flex min-w-0 items-center gap-2 self-stretch sm:flex-1 sm:self-auto">
            {!onClose ? (
              <Link
                aria-label={returnLabel}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-white/20 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2"
                href={returnHref}
                title={returnLabel}
              >
                <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="m14 6-6 6 6 6M8 12h12" />
                </svg>
              </Link>
            ) : null}
            <div className="min-w-0">
              <h1 className="truncate text-lg font-black">{title}</h1>
              <p className={`text-xs font-semibold ${themeClasses.meta}`}>{t.updatedLabel} {updatedAt}</p>
            </div>
          </div>
          <div className="grid grid-cols-4 items-center gap-2 sm:flex">
            <div
              className={`col-span-4 flex h-8 items-center justify-between gap-2 rounded-md border px-2 text-xs font-bold sm:col-span-1 sm:h-10 sm:justify-start sm:px-3 sm:text-sm ${
                displayedRemainingSeconds === 0 ? "border-coral bg-coral text-white" : "border-white/20"
              }`}
            >
              <span className="tabular-nums">{formatRemainingTime(displayedRemainingSeconds)}</span>
              <button
                className="rounded bg-white px-2 py-0.5 text-xs font-black text-ink sm:py-1"
                onClick={timerRunning ? resetTimer : startTimer}
                type="button"
              >
                {timerRunning ? t.resetTimer : t.startTimer}
              </button>
            </div>
            {onClose ? (
              <button className="h-8 rounded-md border border-white/20 px-2 text-xs font-bold sm:h-10 sm:px-3 sm:text-sm" onClick={close} type="button">
                {t.close}
              </button>
            ) : null}
            <button
              aria-label={t.previousSlide}
              className="h-8 min-w-8 rounded-md border border-white/20 px-2 text-xs font-bold disabled:opacity-35 sm:h-10 sm:min-w-10 sm:px-3 sm:text-sm"
              disabled={active === 0}
              onClick={goPrevious}
              type="button"
            >
              ←
            </button>
            <span className="min-w-10 text-center text-xs font-bold sm:min-w-16 sm:text-sm">
              {active + 1} / {slides.length}
            </span>
            <button
              aria-label={t.nextSlide}
              className="h-8 min-w-8 rounded-md border border-white/20 px-2 text-xs font-bold disabled:opacity-35 sm:h-10 sm:min-w-10 sm:px-3 sm:text-sm"
              disabled={active >= slides.length - 1}
              onClick={goNext}
              type="button"
            >
              →
            </button>
            <button
              className="h-8 rounded-md border border-white/20 px-2 text-xs font-bold sm:h-10 sm:px-3 sm:text-sm"
              onClick={() => setMermaidRenderVersion((version) => version + 1)}
              type="button"
            >
              {t.rerenderMermaid}
            </button>
            <button
              className="col-span-4 hidden h-10 rounded-md bg-white px-3 text-sm font-bold text-ink sm:col-span-1 sm:block"
              onClick={toggleFullscreen}
              type="button"
            >
              {isFullscreen ? t.exitFullscreen : t.fullscreen}
            </button>
          </div>
        </header>

        <div className="h-1 bg-white/10">
          <div className="h-full bg-coral transition-all" style={{ width: `${progress}%` }} />
        </div>

        <section className="public-slide-stage flex min-h-0 flex-1 items-center justify-center px-2 py-2 sm:px-6 sm:py-4 lg:px-10">
          <div className="public-slide-frame">
            <div className={`aspect-video overflow-hidden rounded-lg shadow-panel ${themeClasses.slide}`}>
              <SlideCanvas
                html={current.html}
                key={`${current.index}-${mermaidRenderVersion}`}
                settings={settings}
              />
            </div>
          </div>
        </section>

        <footer className="hidden min-h-10 shrink-0 items-center justify-center px-4 pb-3 text-xs font-semibold text-white/45 sm:flex">
          <span className="sm:hidden">← / → / Space</span>
          <span className="hidden sm:inline">← / → / Space / F</span>
        </footer>
      </div>
    </main>
  );
}
