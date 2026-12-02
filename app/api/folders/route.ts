import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { folderKinds } from "@/lib/folders";
import { folderIdSchema } from "@/lib/folder-validation";
import { createFolder, deleteFolder, listFolders, moveToFolder, renameFolder } from "@/lib/folder-store";

const id = folderIdSchema;
const name = z.string().trim().min(1).max(80);
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), kind: z.enum(folderKinds), name }),
  z.object({ action: z.literal("rename"), id, name }),
  z.object({ action: z.literal("delete"), id }),
  z.object({ action: z.literal("move"), kind: z.enum(folderKinds), itemId: id, folderId: id.nullable() }),
]);

function apiError(error: unknown) {
  if (error instanceof Response) return error;
  if (error instanceof z.ZodError || error instanceof SyntaxError) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  console.error(error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    return NextResponse.json({ folders: await listFolders(user.id) });
  } catch (error) { return apiError(error); }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const input = mutation.parse(await request.json());
    if (input.action === "create") return NextResponse.json({ folder: await createFolder(user.id, input.kind, input.name) }, { status: 201 });
    const success = input.action === "move"
      ? await moveToFolder(user.id, input.kind, input.itemId, input.folderId)
      : input.action === "rename"
        ? await renameFolder(input.id, user.id, input.name)
        : await deleteFolder(input.id, user.id);
    return success ? new Response(null, { status: 204 }) : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (error) { return apiError(error); }
}
