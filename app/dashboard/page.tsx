"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, type Key, useEffect, useState } from "react";
import { Button, Card, Chip, Tabs, Tooltip } from "ufoo-ui";
import { Header } from "@/components/Header";
import { FolderSelect, FolderToolbar, foldersForKind, useLibraryFolders } from "@/components/LibraryFolders";
import { inFolder } from "@/lib/folders";
import { LoadingBlock } from "@/components/LoadingBlock";
import { SlideContent } from "@/components/SlideContent";
import { useAuth } from "@/components/AuthProvider";
import { useLanguage } from "@/lib/i18n";
import { parseDeckMarkdown, renderSlides, slideThemeClasses } from "@/lib/markdown";

type DeckSummary = {
  folderId?: string | null;
  id: string;
  markdown: string;
  title: string;
  slug: string;
  visibility: "private" | "public";
  updatedAt: string;
};

type SharedSlideSummary = {
  folderId?: string | null;
  id: string;
  title: string;
  markdown: string;
  updatedAt: string;
};

type MediaSummary = {
  folderId?: string | null;
  contentType: string;
  id: string;
  filename: string;
  markdown: string;
  size: number;
  updatedAt: string;
  url: string;
};

type DashboardTab = "decks" | "media" | "shared";

function parseDashboardTab(value: string | null): DashboardTab {
  if (value === "media" || value === "shared") {
    return value;
  }
  return "decks";
}

function DashboardLoading() {
  const { t } = useLanguage();
  return <main className="p-6">{t.loading}</main>;
}

function DashboardSlideThumbnail({ markdown }: { markdown: string }) {
  const settings = parseDeckMarkdown(markdown).settings;
  const themeClasses = slideThemeClasses(settings.theme);
  const slide = renderSlides(markdown)[0];

  return (
    <div className={`aspect-video overflow-hidden rounded-md border border-line ${themeClasses.slide}`}>
      <div className="relative h-full">
        {settings.header ? (
          <div className="pointer-events-none absolute left-2 right-2 top-1 z-10 truncate text-[0.42rem] font-semibold opacity-60">
            {settings.header}
          </div>
        ) : null}
        {slide ? (
          <SlideContent
            className="slide-content slide-thumbnail-content flex h-full flex-col justify-center px-2 py-3"
            html={slide.html}
          />
        ) : (
          <div className="grid h-full place-items-center text-xs text-stone-600" />
        )}
        {settings.footer ? (
          <div className="pointer-events-none absolute bottom-1 left-2 right-2 z-10 truncate text-[0.42rem] font-semibold opacity-60">
            {settings.footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ViewIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 15H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </svg>
  );
}

function DashboardContent() {
  const { user, loading, token } = useAuth();
  const { language, t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState<DashboardTab>(() => parseDashboardTab(searchParams.get("tab")));
  const [decks, setDecks] = useState<DeckSummary[]>([]);
  const [media, setMedia] = useState<MediaSummary[]>([]);
  const [sharedSlides, setSharedSlides] = useState<SharedSlideSummary[]>([]);
  const [copiedMediaId, setCopiedMediaId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const folderState = useLibraryFolders();
  const [selectedFolders, setSelectedFolders] = useState({ decks: "all", shared: "all", media: "all" });
  const selectedFolder = selectedFolders[activeTab];
  const tabFolders = foldersForKind(folderState.folders, activeTab);
  const visibleDecks = decks.filter((item) => inFolder(item, selectedFolder));
  const visibleSlides = sharedSlides.filter((item) => inFolder(item, selectedFolder));
  const visibleMedia = media.filter((item) => inFolder(item, selectedFolder));
  const folderQuery = selectedFolder && selectedFolder !== "all" ? `?folderId=${encodeURIComponent(selectedFolder)}` : "";

  async function folderAction(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await action(); }
    catch { setError(t.folderFailed); throw new Error(t.folderFailed); }
    finally { setBusy(false); }
  }

  function moveItem(id: string, folderId: string) {
    void folderAction(async () => {
      await folderState.mutate({ action: "move", kind: activeTab, itemId: id, folderId: folderId || null });
      const update = <T extends { id: string; folderId?: string | null }>(items: T[]) => items.map((item) => item.id === id ? { ...item, folderId: folderId || null } : item);
      if (activeTab === "decks") setDecks(update);
      if (activeTab === "shared") setSharedSlides(update);
      if (activeTab === "media") setMedia(update);
    }).catch(() => {});
  }

  useEffect(() => {
    function syncTabFromUrl() {
      setActiveTab(parseDashboardTab(new URLSearchParams(window.location.search).get("tab")));
    }

    window.addEventListener("popstate", syncTabFromUrl);
    return () => window.removeEventListener("popstate", syncTabFromUrl);
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [loading, router, user]);

  useEffect(() => {
    async function load() {
      if (!user) return;
      setError(null);
      setListLoading(true);
      try {
        const idToken = await token();
        const [deckResponse, mediaResponse, sharedSlideResponse] = await Promise.all([
          fetch("/api/presentations", {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
          fetch("/api/media", {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
          fetch("/api/shared-slides", {
            headers: { Authorization: `Bearer ${idToken}` },
          }),
        ]);
        if (!deckResponse.ok || !mediaResponse.ok || !sharedSlideResponse.ok) {
          setError(t.listLoadFailed);
          return;
        }
        const deckData = (await deckResponse.json()) as { decks: DeckSummary[] };
        const mediaData = (await mediaResponse.json()) as { media: MediaSummary[] };
        const sharedSlideData = (await sharedSlideResponse.json()) as { slides: SharedSlideSummary[] };
        setDecks(deckData.decks);
        setMedia(mediaData.media);
        setSharedSlides(sharedSlideData.slides);
      } catch {
        setError(t.listLoadFailed);
      } finally {
        setListLoading(false);
      }
    }
    load();
  }, [t, token, user]);

  async function deleteSharedSlide(id: string) {
    setBusy(true);
    setError(null);
    try {
      const idToken = await token();
      const response = await fetch(`/api/shared-slides/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        throw new Error(t.sharedSlideDeleteFailed);
      }
      setSharedSlides((slides) => slides.filter((slide) => slide.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.sharedSlideDeleteFailed);
    } finally {
      setBusy(false);
    }
  }

  async function deleteDeck(id: string) {
    setBusy(true);
    setError(null);
    try {
      const idToken = await token();
      const response = await fetch(`/api/presentations/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        throw new Error(t.deckDeleteFailed);
      }
      setDecks((currentDecks) => currentDecks.filter((deck) => deck.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deckDeleteFailed);
    } finally {
      setBusy(false);
    }
  }

  async function uploadMedia(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const idToken = await token();
      const formData = new FormData();
      formData.set("file", file);
      if (selectedFolder && selectedFolder !== "all") formData.set("folderId", selectedFolder);
      const response = await fetch("/api/media", {
        method: "POST",
        headers: { Authorization: `Bearer ${idToken}` },
        body: formData,
      });
      if (!response.ok) {
        throw new Error(t.mediaUploadFailed);
      }
      const data = (await response.json()) as { media: MediaSummary };
      setMedia((currentMedia) => [data.media, ...currentMedia]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mediaUploadFailed);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMedia(id: string) {
    setBusy(true);
    setError(null);
    try {
      const idToken = await token();
      const response = await fetch(`/api/media/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) {
        throw new Error(t.mediaDeleteFailed);
      }
      setMedia((currentMedia) => currentMedia.filter((item) => item.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : t.mediaDeleteFailed);
    } finally {
      setBusy(false);
    }
  }

  async function copyMediaMarkdown(item: MediaSummary) {
    setError(null);
    try {
      await navigator.clipboard.writeText(item.markdown);
      setCopiedMediaId(item.id);
      window.setTimeout(() => setCopiedMediaId((currentId) => (currentId === item.id ? null : currentId)), 1200);
    } catch {
      setError(t.copyMarkdownFailed);
    }
  }

  function changeTab(tabKey: Key) {
    const tab = parseDashboardTab(String(tabKey));
    setActiveTab(tab);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("tab", tab);
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `/dashboard?${nextQuery}` : "/dashboard", { scroll: false });
  }

  if (loading || !user) {
    return <main className="p-6">{t.loading}</main>;
  }

  return (
    <>
      <Header />
      <main className="w-full px-4 py-6 sm:py-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-black sm:text-3xl">{t.decksTitle}</h1>
            <p className="mt-1 truncate text-sm text-stone-600">{user.email}</p>
          </div>
          <div className="flex w-full justify-stretch sm:w-auto sm:justify-end">
            {(() => {
              switch (activeTab) {
                case "decks":
                  return (
                    <Link className="w-full sm:w-auto" href={`/presentations/new${folderQuery}`}>
                      <Button className="w-full sm:w-auto" variant="primary">
                        {t.createDeck}
                      </Button>
                    </Link>
                  );
                case "shared":
                  return (
                    <Link className="w-full sm:w-auto" href={`/shared-slides/new${folderQuery}`}>
                      <Button className="w-full sm:w-auto" variant="primary">
                        {t.createSharedSlide}
                      </Button>
                    </Link>
                  );
                case "media":
                  return (
                    <label className="inline-flex w-full cursor-pointer justify-center rounded-md bg-mint px-4 py-2 text-sm font-semibold text-white shadow-sm sm:w-auto">
                      {t.uploadMedia}
                      <input
                        accept="image/*,video/*"
                        className="sr-only"
                        disabled={busy}
                        onChange={(event) =>
                          uploadMedia(event.target.files?.[0] ?? null)
                        }
                        type="file"
                      />
                    </label>
                  );
                default:
                  return (
                    <Link className="w-full sm:w-auto" href={`/presentations/new${folderQuery}`}>
                      <Button className="w-full sm:w-auto" variant="primary">
                        {t.createDeck}
                      </Button>
                    </Link>
                  );
              }
            })()}
          </div>
        </div>
        <Tabs
          aria-label={t.decksTitle}
          className="mb-5 overflow-x-auto"
          selectedKey={activeTab}
          onSelectionChange={changeTab}
        >
          <Tabs.List className="min-w-max rounded-md border border-line bg-white p-1">
            <Tabs.Tab className="rounded px-3 py-2 text-sm font-semibold" id="decks">
              {t.deckTab}
            </Tabs.Tab>
            <Tabs.Tab className="rounded px-3 py-2 text-sm font-semibold" id="shared">
              {t.sharedSlidesTab}
            </Tabs.Tab>
            <Tabs.Tab className="rounded px-3 py-2 text-sm font-semibold" id="media">
              {t.mediaTab}
            </Tabs.Tab>
          </Tabs.List>
        </Tabs>
        <FolderToolbar key={activeTab} folders={tabFolders} selected={selectedFolder}
          disabled={busy || listLoading || folderState.loading || !!folderState.error}
          onSelect={(id) => setSelectedFolders((current) => ({ ...current, [activeTab]: id }))}
          onCreate={(name) => folderAction(async () => {
            const data = await folderState.mutate({ action: "create", kind: activeTab, name });
            if (!data) return;
            folderState.setFolders((current) => [...current, data.folder]);
            setSelectedFolders((current) => ({ ...current, [activeTab]: data.folder.id }));
          })}
          onRename={(name) => folderAction(async () => {
            await folderState.mutate({ action: "rename", id: selectedFolder, name });
            folderState.setFolders((current) => current.map((folder) => folder.id === selectedFolder ? { ...folder, name } : folder));
          })}
          onDelete={() => folderAction(async () => {
            await folderState.mutate({ action: "delete", id: selectedFolder });
            folderState.setFolders((current) => current.filter((folder) => folder.id !== selectedFolder));
            const clear = <T extends { folderId?: string | null }>(items: T[]) => items.map((item) => item.folderId === selectedFolder ? { ...item, folderId: null } : item);
            setDecks(clear); setSharedSlides(clear); setMedia(clear);
            setSelectedFolders((current) => ({ ...current, [activeTab]: "" }));
          })}
        />
        {folderState.error ? <p role="alert" className="mb-4 text-sm text-red-700">{folderState.error}</p> : null}
        {error ? <p role="alert" className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
        {listLoading ? <LoadingBlock label={t.loading} /> : null}
        {!listLoading && activeTab === "decks" && visibleDecks.length ? (
          <div className="grid gap-3">
            {visibleDecks.map((deck) => (
              <Card className="border border-line bg-white/90 shadow-panel" key={deck.id}>
                <Card.Content>
                  <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-center">
                    <DashboardSlideThumbnail markdown={deck.markdown} />
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-black sm:text-xl">{deck.title}</h2>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-stone-600">
                        <Chip color={deck.visibility === "public" ? "accent" : "default"} size="sm" variant="soft">
                          {deck.visibility === "public" ? t.public : t.private}
                        </Chip>
                        <span>{t.updated}: {new Date(deck.updatedAt).toLocaleString(language === "ja" ? "ja-JP" : "en-US")}</span>
                      </div>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-1 sm:max-w-sm sm:justify-end">
                      <FolderSelect folders={tabFolders} value={deck.folderId ?? ""} disabled={busy || folderState.loading || !!folderState.error} onChange={(id) => moveItem(deck.id, id)} />
                      {deck.visibility === "public" ? (
                        <Tooltip>
                          <Link href={`/view/${deck.slug}`} target="_blank">
                            <Button isIconOnly aria-label={t.view} size="sm" variant="outline">
                              <ViewIcon />
                            </Button>
                          </Link>
                          <Tooltip.Content>{t.view}</Tooltip.Content>
                        </Tooltip>
                      ) : null}
                      <Tooltip>
                        <Button
                          isIconOnly
                          aria-label={t.delete}
                          isDisabled={busy}
                          size="sm"
                          variant="outline"
                          onPress={() => deleteDeck(deck.id)}
                        >
                          <DeleteIcon />
                        </Button>
                        <Tooltip.Content>{t.delete}</Tooltip.Content>
                      </Tooltip>
                      <Tooltip>
                        <Link href={`/presentations/${deck.id}/edit`}>
                          <Button isIconOnly aria-label={t.edit} size="sm" variant="primary">
                            <EditIcon />
                          </Button>
                        </Link>
                        <Tooltip.Content>{t.edit}</Tooltip.Content>
                      </Tooltip>
                    </div>
                  </div>
                </Card.Content>
              </Card>
            ))}
          </div>
        ) : null}
        {!listLoading && activeTab === "decks" && !visibleDecks.length ? (
          <Card className="border border-dashed border-line bg-white/80">
            <Card.Content className="items-center p-6 text-center sm:p-10">
            <p className="mb-4 font-semibold text-stone-700">{selectedFolder === "all" ? t.noDecks : t.emptyFolder}</p>
            <Link href={`/presentations/new${folderQuery}`}>
              <Button variant="primary">{t.createDeck}</Button>
            </Link>
            </Card.Content>
          </Card>
        ) : null}
        {!listLoading && activeTab === "media" && visibleMedia.length ? (
          <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 min-[1800px]:grid-cols-6">
            {visibleMedia.map((item) => (
              <Card className="h-full min-w-0 border border-line bg-white/90 shadow-panel" key={item.id}>
                <Card.Content className="h-full min-w-0 content-start gap-2 p-3">
                <div className="aspect-video min-w-0 overflow-hidden rounded-lg border border-line bg-paper">
                  {item.contentType.startsWith("video/") ? (
                    <video className="block size-full max-h-full max-w-full bg-black object-contain" controls preload="metadata" src={item.url} title={item.filename} />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img alt={item.filename} className="block size-full max-h-full max-w-full object-contain" src={item.url} />
                  )}
                </div>
                <h2 className="truncate text-sm font-black">{item.filename}</h2>
                <FolderSelect folders={tabFolders} value={item.folderId ?? ""} disabled={busy || folderState.loading || !!folderState.error} onChange={(id) => moveItem(item.id, id)} />
                <p className="text-xs text-stone-600">{Math.ceil(item.size / 1024)} KB</p>
                <div className="flex min-w-0 items-center rounded-lg bg-stone-100">
                  <code className="min-w-0 flex-1 truncate bg-transparent p-2 text-xs">{item.markdown}</code>
                  <Tooltip>
                  <Button
                    isIconOnly
                    aria-label={`${t.copyMarkdown}: ${item.filename}`}
                    className="mr-1"
                    size="sm"
                    variant="ghost"
                    onPress={() => copyMediaMarkdown(item)}
                  >
                    {copiedMediaId === item.id ? (
                      <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    ) : (
                      <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24">
                        <rect height="14" rx="2" width="14" x="8" y="8" />
                        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                      </svg>
                    )}
                  </Button>
                  <Tooltip.Content>{t.copyMarkdown}</Tooltip.Content>
                  </Tooltip>
                </div>
                <Button
                  className="w-full sm:w-fit"
                  isDisabled={busy}
                  size="sm"
                  variant="outline"
                  onPress={() => deleteMedia(item.id)}
                >
                  {t.delete}
                </Button>
                </Card.Content>
              </Card>
            ))}
          </div>
        ) : null}
        {!listLoading && activeTab === "media" && !visibleMedia.length ? (
          <Card className="border border-dashed border-line bg-white/80">
            <Card.Content className="flex flex-col items-center justify-center p-6 text-center sm:p-10">
              <p className="mb-4 font-semibold text-stone-700">{selectedFolder === "all" ? t.noMedia : t.emptyFolder}</p>
              <label className="cursor-pointer justify-center rounded-md bg-mint px-4 py-2 text-sm font-semibold text-white shadow-sm">
                {t.uploadMedia}
                <input
                  accept="image/*,video/*"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => uploadMedia(event.target.files?.[0] ?? null)}
                  type="file"
                />
              </label>
            </Card.Content>
          </Card>
        ) : null}
        {!listLoading && activeTab === "shared" && visibleSlides.length ? (
          <div className="grid gap-3">
            {visibleSlides.map((slide) => (
              <Card className="border border-line bg-white/90 shadow-panel" key={slide.id}>
                <Card.Content>
                  <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-center">
                    <DashboardSlideThumbnail markdown={slide.markdown} />
                    <div className="min-w-0">
                      <h2 className="truncate text-lg font-black sm:text-xl">{slide.title}</h2>
                      <p className="mt-1 text-sm text-stone-600">
                        {t.updated}: {new Date(slide.updatedAt).toLocaleString(language === "ja" ? "ja-JP" : "en-US")}
                      </p>
                      <p className="mt-2 truncate text-sm text-stone-600">{slide.markdown.split("\n").slice(0, 2).join(" ")}</p>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-1 sm:max-w-sm sm:justify-end">
                      <FolderSelect folders={tabFolders} value={slide.folderId ?? ""} disabled={busy || folderState.loading || !!folderState.error} onChange={(id) => moveItem(slide.id, id)} />
                      <Tooltip>
                        <Button
                          isIconOnly
                          aria-label={t.delete}
                          isDisabled={busy}
                          size="sm"
                          variant="outline"
                          onPress={() => deleteSharedSlide(slide.id)}
                        >
                          <DeleteIcon />
                        </Button>
                        <Tooltip.Content>{t.delete}</Tooltip.Content>
                      </Tooltip>
                      <Tooltip>
                        <Link href={`/shared-slides/${slide.id}/edit`}>
                          <Button isIconOnly aria-label={t.edit} size="sm" variant="primary">
                            <EditIcon />
                          </Button>
                        </Link>
                        <Tooltip.Content>{t.edit}</Tooltip.Content>
                      </Tooltip>
                    </div>
                  </div>
                </Card.Content>
              </Card>
            ))}
          </div>
        ) : null}
        {!listLoading && activeTab === "shared" && !visibleSlides.length ? (
          <Card className="border border-dashed border-line bg-white/80">
            <Card.Content className="items-center p-6 text-center sm:p-10">
            <p className="mb-4 font-semibold text-stone-700">{selectedFolder === "all" ? t.noSharedSlides : t.emptyFolder}</p>
            <Link href={`/shared-slides/new${folderQuery}`}>
              <Button variant="primary">{t.createSharedSlide}</Button>
            </Link>
            </Card.Content>
          </Card>
        ) : null}
      </main>
    </>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <DashboardContent />
    </Suspense>
  );
}
