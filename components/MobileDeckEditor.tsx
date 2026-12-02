"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SlideContent } from "@/components/SlideContent";
import { SlidePreview } from "@/components/SlidePreview";
import { PdfExportButton } from "@/components/PdfExportButton";
import { useLanguage } from "@/lib/i18n";
import { insertTextareaTab } from "@/lib/textarea";
import { slideThemeClasses, type SlideDeckSettings } from "@/lib/markdown";

type Props = {
  title: string;
  markdown: string;
  activeMarkdown: string;
  activeIndex: number;
  slides: { html: string; title: string }[];
  settings: SlideDeckSettings;
  busy: boolean;
  unsaved: boolean;
  minutes: number;
  visibility: "private" | "public";
  onTitleChange: (value: string) => void;
  onMarkdownChange: (value: string) => void;
  onSelect: (index: number) => void;
  onAdd: () => void;
  onDelete: () => void;
  onSave: () => void;
  onPresent: () => void;
  onTheme: () => void;
  onMedia: () => void;
  onLibrary: () => void;
  onAi: () => void;
  onFullMarkdown: () => void;
  onMinutesChange: (value: number) => void;
  onVisibilityChange: (value: "private" | "public") => void;
  onStatus: (value: string) => void;
  onError: (value: string | null) => void;
};

function Icon({ children }: { children: ReactNode }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{children}</svg>;
}

export function MobileDeckEditor(props: Props) {
  const { language, t } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [panel, setPanel] = useState<"insert" | "more" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filmstrip = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const shell = useRef<HTMLElement>(null);
  const theme = slideThemeClasses(props.settings.theme);
  const more = language === "ja" ? "その他" : "More";
  const insert = language === "ja" ? "挿入" : "Insert";
  const done = language === "ja" ? "完了" : "Done";

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => shell.current?.style.setProperty("--mobile-editor-height", `${viewport.height}px`);
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    filmstrip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [props.activeIndex]);

  useEffect(() => {
    if (editing) editor.current?.focus();
  }, [editing]);

  function openPanel(value: "insert" | "more") {
    setPanel(value);
    dialog.current?.showModal();
  }

  function closePanel() {
    dialog.current?.close();
    setPanel(null);
  }

  function action(callback: () => void) {
    closePanel();
    callback();
  }

  return (
    <section ref={shell} className="mobile-deck-editor lg:hidden" aria-label={t.pageEdit}>
      <header className="mobile-editor-header">
        {editing ? (
          <button className="mobile-icon-button" aria-label={done} onClick={() => setEditing(false)} type="button"><Icon><path d="m5 12 4 4L19 6" /></Icon></button>
        ) : (
          <Link className="mobile-icon-button" aria-label={t.dashboard} href="/dashboard"><Icon><path d="m14 6-6 6 6 6" /></Icon></Link>
        )}
        <div className="min-w-0 flex-1">
          <input aria-label={language === "ja" ? "スライドのタイトル" : "Presentation title"} className="mobile-editor-title" value={props.title} onChange={(event) => props.onTitleChange(event.target.value)} />
          <span className="mobile-save-status" role="status">{props.busy ? t.saving : props.unsaved ? t.unsavedChanges : t.saved}</span>
        </div>
        <button className="mobile-icon-button" aria-label={t.presentationView} onClick={props.onPresent} type="button"><Icon><rect x="3" y="4" width="18" height="13" rx="2" /><path d="m10 8 5 3-5 3ZM12 17v4m-4 0h8" /></Icon></button>
        <button className="mobile-icon-button mobile-save-button" aria-label={t.save} disabled={props.busy || !props.title.trim() || !props.unsaved} onClick={props.onSave} type="button"><Icon><path d="m5 12 4 4L19 6" /></Icon></button>
        <button className="mobile-icon-button" aria-label={more} aria-haspopup="dialog" onClick={() => openPanel("more")} type="button"><Icon><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></Icon></button>
      </header>

      <div className={`mobile-editor-stage ${editing ? "is-editing" : ""}`}>
        {editing ? (
          <textarea ref={editor} aria-label={t.pageEdit} className="editor-markdown-textarea mobile-slide-textarea" value={props.activeMarkdown} onChange={(event) => props.onMarkdownChange(event.target.value)} onKeyDown={(event) => insertTextareaTab(event, props.onMarkdownChange)} spellCheck={false} />
        ) : (
          <SlidePreview activeIndex={props.activeIndex} className="mobile-slide-preview editor-slide-preview" frameClassName="editor-slide-preview-frame" hideControls markdown={props.markdown} onActiveIndexChange={props.onSelect} />
        )}
      </div>

      <div className="mobile-slide-position">
        <button className="mobile-icon-button" aria-label={t.previousPage} disabled={props.activeIndex === 0} onClick={() => props.onSelect(props.activeIndex - 1)} type="button"><Icon><path d="m14 6-6 6 6 6" /></Icon></button>
        <span aria-live="polite">{props.activeIndex + 1} / {props.slides.length}</span>
        <button className="mobile-icon-button" aria-label={t.nextPage} disabled={props.activeIndex === props.slides.length - 1} onClick={() => props.onSelect(props.activeIndex + 1)} type="button"><Icon><path d="m10 6 6 6-6 6" /></Icon></button>
      </div>
      <div className="mobile-filmstrip" ref={filmstrip} role="group" aria-label={t.decksTitle}>
        {props.slides.map((slide, index) => (
          <button key={index} className="mobile-thumbnail" aria-label={`${t.slidePage} ${index + 1}: ${slide.title}`} aria-current={index === props.activeIndex ? "true" : undefined} onClick={() => props.onSelect(index)} type="button">
            <span className="mobile-thumbnail-number">{index + 1}</span>
            <div className={`mobile-thumbnail-frame ${theme.slide}`}>
              {props.settings.header ? <span className="mobile-thumbnail-header">{props.settings.header}</span> : null}
              <SlideContent className="slide-content slide-thumbnail-content flex h-full flex-col justify-center px-2 py-3" html={slide.html} />
              {props.settings.footer ? <span className="mobile-thumbnail-footer">{props.settings.footer}</span> : null}
            </div>
          </button>
        ))}
        <button className="mobile-add-slide" aria-label={t.newPage} onClick={props.onAdd} type="button"><Icon><path d="M12 5v14M5 12h14" /></Icon></button>
      </div>
      <nav className="mobile-editor-actions" aria-label={t.pageEdit}>
        <button aria-pressed={editing} onClick={() => setEditing(!editing)} type="button"><Icon>{editing ? <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8h10M7 12h6" /></> : <><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15Z" /></>}</Icon><span>{editing ? t.preview : t.edit}</span></button>
        <button aria-haspopup="dialog" onClick={() => openPanel("insert")} type="button"><Icon><path d="M12 5v14M5 12h14" /></Icon><span>{insert}</span></button>
        <button onClick={props.onTheme} type="button"><Icon><path d="M4 20 10 4h4l6 16M7 14h10" /></Icon><span>{t.slideTheme}</span></button>
        <button onClick={props.onAi} type="button"><Icon><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5ZM20 2v4m-2-2h4" /></Icon><span>{t.aiAgent}</span></button>
      </nav>

      <dialog ref={dialog} className="mobile-editor-sheet" aria-labelledby="mobile-sheet-title" onClose={() => setPanel(null)} onClick={(event) => { if (event.target === event.currentTarget) closePanel(); }}>
        <div className="mobile-sheet-heading"><h2 id="mobile-sheet-title">{panel === "insert" ? insert : more}</h2><button className="mobile-icon-button" aria-label={t.close} onClick={closePanel} type="button"><Icon><path d="m6 6 12 12M6 18 18 6" /></Icon></button></div>
        <div className="mobile-sheet-content">
          {panel === "insert" ? <>
            <button onClick={() => action(props.onAdd)} type="button">＋ {t.newPage}</button>
            <button onClick={() => action(props.onMedia)} type="button">{t.mediaTab}</button>
            <button onClick={() => action(props.onLibrary)} type="button">{t.sharedSlidesTab}</button>
          </> : <>
            <button onClick={() => action(props.onFullMarkdown)} type="button">{t.fullMarkdown}</button>
            <button onClick={() => action(props.onTheme)} type="button">{t.themeSettings}</button>
            <label>{t.presentationTime}<span><input type="number" min={1} max={180} value={props.minutes} onChange={(event) => props.onMinutesChange(Math.max(1, Math.min(180, Number(event.target.value) || 1)))} /> {t.minutesUnit}</span></label>
            <label>{t.public}<input type="checkbox" checked={props.visibility === "public"} onChange={(event) => props.onVisibilityChange(event.target.checked ? "public" : "private")} /></label>
            <PdfExportButton markdown={props.markdown} title={props.title} onStatus={props.onStatus} onError={props.onError} />
            <button className="mobile-delete-slide" onClick={() => action(props.onDelete)} type="button">{t.deletePage}</button>
          </>}
        </div>
      </dialog>
    </section>
  );
}
