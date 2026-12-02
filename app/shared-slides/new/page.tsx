import { SharedSlideEditor } from "@/components/SharedSlideEditor";

export default async function NewSharedSlidePage({ searchParams }: { searchParams: Promise<{ folderId?: string }> }) {
  const { folderId } = await searchParams;
  return <SharedSlideEditor mode="new" initialFolderId={folderId} />;
}
