import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createSlide, listSlides } from "@/lib/database";
import { splitSlides } from "@/lib/markdown";
import { folderIdSchema } from "@/lib/folder-validation";

const createSlideSchema = z.object({
  folderId: folderIdSchema.nullable().optional(),
  title: z.string().trim().min(1).max(80),
  markdown: z
    .string()
    .trim()
    .min(1)
    .max(8000)
    .refine((markdown) => splitSlides(markdown).length === 1 && !/\n---\s*(?:\n|$)/.test(markdown), {
      message: "共有スライドは1ページだけ保存できます",
    }),
});

function apiError(error: unknown) {
  if (error instanceof Response) {
    return error;
  }
  console.error(error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const slides = await listSlides(user.id);

    return NextResponse.json({ slides });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const input = createSlideSchema.parse(await request.json());

    const slide = await createSlide({ userId: user.id, title: input.title, markdown: input.markdown, folderId: input.folderId });

    return NextResponse.json({ slide }, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.flatten() }, { status: 400 });
    }
    return apiError(error);
  }
}
