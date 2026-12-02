export const folderKinds = ["decks", "shared", "media"] as const;
export type FolderKind = (typeof folderKinds)[number];
export type LibraryFolder = { id: string; name: string; kind: FolderKind };

export function inFolder(item: { folderId?: string | null }, selected: string) {
  return selected === "all" || (item.folderId ?? "") === selected;
}
