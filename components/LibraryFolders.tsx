"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useLanguage } from "@/lib/i18n";
import type { FolderKind, LibraryFolder } from "@/lib/folders";

export function useLibraryFolders() {
  const { user, token } = useAuth();
  const { t } = useLanguage();
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    if (!user) return;
    void (async () => {
      setLoading(true);
      try {
        const response = await fetch("/api/folders", { headers: { Authorization: `Bearer ${await token()}` } });
        if (!response.ok) throw new Error();
        const data = await response.json() as { folders: LibraryFolder[] };
        if (active) { setFolders(data.folders); setError(null); }
      } catch { if (active) setError(t.folderFailed); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [user, token, t.folderFailed]);
  async function mutate(input: object) {
    const response = await fetch("/api/folders", {
      method: "POST",
      headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (!response.ok) throw new Error(t.folderFailed);
    return response.status === 204 ? null : await response.json() as { folder: LibraryFolder };
  }
  return { folders, setFolders, error, loading, mutate };
}

export function FolderSelect({ folders, value, onChange, disabled, filter = false }: {
  folders: LibraryFolder[]; value: string; onChange: (value: string) => void; disabled?: boolean; filter?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <select aria-label={filter ? t.filterFolder : t.moveFolder} className="min-w-0 max-w-full rounded-md border border-line bg-white px-3 py-2 text-sm disabled:opacity-50" disabled={disabled} value={value} onChange={(event) => onChange(event.target.value)}>
      {filter ? <option value="all">{t.allFolders}</option> : null}
      <option value="">{t.unfiled}</option>
      {[...folders].sort((a, b) => a.name.localeCompare(b.name)).map((folder) => <option key={folder.id} value={folder.id}>{folder.name}</option>)}
    </select>
  );
}

export function FolderToolbar({ folders, selected, onSelect, onCreate, onRename, onDelete, disabled }: {
  folders: LibraryFolder[]; selected: string; onSelect: (id: string) => void;
  onCreate: (name: string) => Promise<void>; onRename: (name: string) => Promise<void>; onDelete: () => Promise<void>; disabled: boolean;
}) {
  const { t } = useLanguage();
  const [editing, setEditing] = useState<"create" | "rename" | null>(null);
  const [name, setName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const current = folders.find((folder) => folder.id === selected);
  const buttonClass = "rounded-md border border-line bg-white px-3 py-2 text-sm font-semibold disabled:opacity-50";
  return <div className="mb-5 grid gap-3 rounded-lg border border-line bg-white/80 p-3">
    <div className="flex flex-wrap items-center gap-2">
      <FolderSelect folders={folders} value={selected} onChange={(id) => { onSelect(id); setEditing(null); setConfirmDelete(false); }} disabled={disabled} filter />
      <button className={buttonClass} disabled={disabled} onClick={() => { setName(""); setEditing("create"); setConfirmDelete(false); }}>{t.createFolder}</button>
      {current ? <>
        <button className={buttonClass} disabled={disabled} onClick={() => { setName(current.name); setEditing("rename"); setConfirmDelete(false); }}>{t.renameFolder}</button>
        <button className={buttonClass} disabled={disabled} onClick={() => { setEditing(null); setConfirmDelete(true); }}>{t.deleteFolder}</button>
      </> : null}
    </div>
    {editing ? <form className="flex flex-wrap gap-2" onSubmit={async (event) => {
      event.preventDefault();
      if (!name.trim() || disabled) return;
      try { await (editing === "create" ? onCreate(name.trim()) : onRename(name.trim())); setEditing(null); } catch { /* Parent displays the error and preserves the input. */ }
    }}>
      <input aria-label={t.folderName} autoFocus className="min-w-0 rounded-md border border-line px-3 py-2 text-sm" maxLength={80} required value={name} onChange={(event) => setName(event.target.value)} />
      <button className={buttonClass} disabled={disabled || !name.trim()} type="submit">{t.save}</button>
      <button className={buttonClass} disabled={disabled} type="button" onClick={() => setEditing(null)}>{t.cancel}</button>
    </form> : null}
    {confirmDelete && current ? <div className="flex flex-wrap items-center gap-2 text-sm">
      <p>{t.deleteFolderConfirm(current.name)}</p>
      <button className={buttonClass} disabled={disabled} onClick={async () => { try { await onDelete(); setConfirmDelete(false); } catch { /* Parent displays the error. */ } }}>{t.delete}</button>
      <button className={buttonClass} disabled={disabled} onClick={() => setConfirmDelete(false)}>{t.cancel}</button>
    </div> : null}
  </div>;
}

export function foldersForKind(folders: LibraryFolder[], kind: FolderKind) { return folders.filter((folder) => folder.kind === kind); }
