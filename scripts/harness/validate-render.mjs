import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const base = process.env.HARNESS_BASE_URL || "http://127.0.0.1:3100";
assert(["localhost", "127.0.0.1"].includes(new URL(base).hostname), "Harness is local-only");
assert(process.env.FIRESTORE_EMULATOR_HOST, "Set FIRESTORE_EMULATOR_HOST; never run against production");
const db = getFirestore(initializeApp({ projectId: "demo-lt-slide-editor" }));
const deckId = `render-harness-${randomBytes(6).toString("hex")}`;
const token = `ltsd.${deckId}.${randomBytes(32).toString("base64url")}`;
const deck = db.collection("decks").doc(deckId);
const svg = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="teal"/></svg>')}`;
const savedMarkdown = `# 描画情報を使った配置テスト\n\n<img src="${svg}" alt="図">`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
async function draft(markdown, extra = {}) {
  const response = await fetch(`${base}/api/ai/deck-agent/render`, {
    method: "POST", headers, body: JSON.stringify({ deckId, markdown, ...extra }),
  });
  assert.equal(response.status, 200, await response.clone().text());
  return response;
}
try {
  await deck.set({ userId: "render-harness", title: "Render harness", markdown: savedMarkdown,
    presentationMinutes: 5, visibility: "private", createdAt: new Date(), updatedAt: new Date(),
    agentTokenHash: createHash("sha256").update(token).digest("hex") });
  assert.equal((await fetch(`${base}/api/ai/deck-agent/render?deckId=${deckId}`)).status, 401);
  assert.equal((await fetch(`${base}/api/ai/deck-agent/render?deckId=other`, { headers })).status, 403);
  assert.equal((await fetch(`${base}/api/ai/deck-agent/render?deckId=${deckId}&slide=0`, { headers })).status, 400);
  assert.equal((await fetch(`${base}/api/ai/deck-agent/render?deckId=${deckId}&slide=99`, { headers })).status, 404);

  const overlap = await (await draft(savedMarkdown)).json();
  assert(overlap.overlaps.length > 0, `Center image must overlap centered heading: ${JSON.stringify(overlap)}`);
  assert.equal(overlap.loadErrors.length, 0);
  assert.equal(overlap.canvas.width, 1280);
  const movedMarkdown = `# 描画情報を使った配置テスト\n\n<img src="${svg}" alt="図" title="lt-media:x=65;y=80;w=30;h=15">`;
  const moved = await (await draft(movedMarkdown)).json();
  assert.equal(moved.overlaps.length, 0, "Moving image into free space must remove overlap");
  assert.equal(moved.outOfBounds.length, 0);
  assert.notEqual(moved.revision, overlap.revision);
  assert.equal((await deck.get()).data().markdown, savedMarkdown, "Draft rendering must not save");

  const overflow = await (await draft(`# Overflow\n\n${Array.from({ length: 20 }, () => "- many lines").join("\n")}`)).json();
  assert(overflow.outOfBounds.length > 0, "Text clipping must be reported");
  const mermaid = await (await draft("# Diagram\n\n```mermaid\nflowchart LR\nA-->B\n```" )).json();
  assert(mermaid.elements.some((e) => e.kind === "diagram"));
  assert.equal(mermaid.loadErrors.length, 0, JSON.stringify(mermaid));
  const invalid = await (await draft("```mermaid\ninvalid syntax here\n```" )).json();
  assert(invalid.loadErrors.length > 0, "Invalid Mermaid must be reported");
  const blocked = await (await draft("# Private URL\n\n![blocked](http://169.254.169.254/metadata)" )).json();
  assert(blocked.blockedUrls.some((url) => url.includes("169.254.169.254")));
  assert(blocked.loadErrors.length > 0);

  const png = await draft(movedMarkdown, { format: "png" });
  assert.equal(png.headers.get("content-type"), "image/png");
  assert.equal(png.headers.get("cache-control"), "no-store");
  const image = Buffer.from(await png.arrayBuffer());
  assert.equal(image.subarray(1, 4).toString(), "PNG");
  if (process.env.HARNESS_SCREENSHOT_PATH) await writeFile(process.env.HARNESS_SCREENSHOT_PATH, image);
  const saved = await (await fetch(`${base}/api/ai/deck-agent/render?deckId=${deckId}`, { headers })).json();
  assert.equal(saved.revision, overlap.revision);
  const discovery = await (await fetch(`${base}/api/ai/deck-agent?deckId=${deckId}`, { headers })).json();
  assert(discovery.titleGeneration.includes("title"));
  const apply = async (markdown, title) => {
    const response = await fetch(`${base}/api/ai/deck-agent`, {
      method: "PUT", headers, body: JSON.stringify({ deckId, markdown, title }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).result;
  };
  await deck.update({ title: "新しいLT" });
  const generated = await apply('---\ntheme: light\n---\n```md\n# Not the title\n```\n\n# **自動生成**と`コード`のタイトル');
  assert.equal(generated.title, "自動生成とコードのタイトル");
  assert.equal((await deck.get()).data().title, generated.title);
  assert.equal((await apply("# Follow-up heading")).title, generated.title, "Existing title should survive small edits");
  assert.equal((await apply("# Content", "ユーザー指定タイトル")).title, "ユーザー指定タイトル");
  await deck.update({ title: "Untitled" });
  assert.equal((await apply("Body without a heading")).title, "Untitled");
  assert.equal(Array.from((await apply(`# ${"あ".repeat(150)}`)).title).length, 120);
  await deck.update({ agentTokenHash: null });
  assert.equal((await fetch(`${base}/api/ai/deck-agent/render?deckId=${deckId}`, { headers })).status, 401);
  console.log("Render harness passed: auth, overlap correction, draft isolation, clipping, Mermaid, network isolation, PNG, revision, automatic titles and revocation");
} finally {
  await deck.delete();
  await db.terminate();
}
