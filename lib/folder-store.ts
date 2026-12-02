import { getAdminFirestore } from "@/lib/firebase-admin";
import type { FolderKind, LibraryFolder } from "@/lib/folders";

const itemCollections = { decks: "decks", shared: "slideLibraryItems", media: "mediaLibraryItems" };

export async function createLibraryItem(kind: FolderKind, data: { userId: string; folderId?: string | null; [key: string]: unknown }) {
  const db = getAdminFirestore();
  const ref = db.collection(itemCollections[kind]).doc();
  await db.runTransaction(async (tx) => {
    if (data.folderId) {
      const folder = await tx.get(db.collection("libraryFolders").doc(data.folderId));
      if (folder.get("userId") !== data.userId || folder.get("kind") !== kind) {
        throw new Response("Invalid folder", { status: 400 });
      }
    }
    tx.create(ref, { ...data, folderId: data.folderId ?? null });
  });
  return ref;
}

export async function listFolders(userId: string): Promise<LibraryFolder[]> {
  const snapshot = await getAdminFirestore().collection("libraryFolders").where("userId", "==", userId).get();
  return snapshot.docs.map((doc) => ({ id: doc.id, name: doc.get("name"), kind: doc.get("kind") }));
}

export async function createFolder(userId: string, kind: FolderKind, name: string) {
  const ref = await getAdminFirestore().collection("libraryFolders").add({ userId, kind, name });
  return { id: ref.id, kind, name };
}

export async function renameFolder(id: string, userId: string, name: string) {
  const ref = getAdminFirestore().collection("libraryFolders").doc(id);
  return getAdminFirestore().runTransaction(async (tx) => {
    const folder = await tx.get(ref);
    if (folder.get("userId") !== userId) return false;
    tx.update(ref, { name });
    return true;
  });
}

export async function moveToFolder(userId: string, kind: FolderKind, itemId: string, folderId: string | null) {
  const db = getAdminFirestore();
  return db.runTransaction(async (tx) => {
    const ref = db.collection(itemCollections[kind]).doc(itemId);
    const item = await tx.get(ref);
    if (item.get("userId") !== userId) return false;
    if (folderId) {
      const folder = await tx.get(db.collection("libraryFolders").doc(folderId));
      if (folder.get("userId") !== userId || folder.get("kind") !== kind) return false;
    }
    tx.update(ref, { folderId });
    return true;
  });
}

export async function deleteFolder(id: string, userId: string) {
  const db = getAdminFirestore();
  return db.runTransaction(async (tx) => {
    const ref = db.collection("libraryFolders").doc(id);
    const folder = await tx.get(ref);
    if (folder.get("userId") !== userId) return false;
    const kind = folder.get("kind") as FolderKind;
    const items = await tx.get(db.collection(itemCollections[kind]).where("userId", "==", userId).where("folderId", "==", id));
    items.docs.forEach((item) => tx.update(item.ref, { folderId: null }));
    tx.delete(ref);
    return true;
  });
}
