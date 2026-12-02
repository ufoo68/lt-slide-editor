import { DeckEditor } from "@/components/DeckEditor";

export default async function NewDeckPage({ searchParams }: { searchParams: Promise<{ folderId?: string }> }) {
  const { folderId } = await searchParams;
  return <DeckEditor mode="new" initialFolderId={folderId} />;
}
