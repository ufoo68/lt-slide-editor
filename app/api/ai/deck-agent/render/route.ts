import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDeckById } from "@/lib/database";
import { parseDeckAgentToken, verifyDeckAgentToken } from "@/lib/deck-agent-token";
import { renderAgentSlide } from "@/lib/render-agent-slide";

export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  deckId: z.string().trim().min(1).max(120),
  slide: z.coerce.number().int().min(1).default(1),
  format: z.enum(["json", "png"]).default("json"),
  markdown: z.string().trim().min(1).max(60000).optional(),
});

async function render(request: NextRequest, raw: unknown) {
  try {
    const input = schema.parse(raw);
    const header = request.headers.get("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7) : "";
    const parsed = parseDeckAgentToken(token);
    if (!parsed) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (parsed.deckId !== input.deckId) return NextResponse.json({ error: "Deck token does not match deckId" }, { status: 403 });
    const deck = await getDeckById(input.deckId);
    if (!deck || !verifyDeckAgentToken({ expectedHash: deck.agentTokenHash, token })) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const result = await renderAgentSlide(input.markdown ?? deck.markdown, input.slide, input.format === "png");
    const headers = { "Cache-Control": "no-store", "X-Deck-Revision": result.revision };
    if (result.image) return new Response(new Uint8Array(result.image), { headers: { ...headers, "Content-Type": "image/png" } });
    return NextResponse.json(result.report, { headers });
  } catch (error) {
    if (error instanceof Response) return error;
    if (error instanceof z.ZodError || error instanceof SyntaxError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    console.error("Slide render failed", error);
    return NextResponse.json({ error: "Slide rendering failed" }, { status: 503 });
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  return render(request, {
    deckId: params.get("deckId"),
    slide: params.get("slide") ?? undefined,
    format: params.get("format") ?? undefined,
  });
}

export async function POST(request: NextRequest) {
  try { return await render(request, await request.json()); }
  catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
}
