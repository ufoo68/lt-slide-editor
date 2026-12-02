import assert from "node:assert/strict";
import { inFolder } from "../../lib/folders.ts";

// Intentionally restricted to disposable accounts in the local Auth emulator.
const base = "http://localhost:3000";
const email = `folder-check-${Date.now()}@example.test`;
const password = "LocalFolderCheck123!";
const accounts = [];
assert.equal(inFolder({}, ""), true);
assert.equal(inFolder({ folderId: null }, ""), true);
assert.equal(inFolder({ folderId: "a" }, ""), false);
assert.equal(inFolder({ folderId: "a" }, "all"), true);
const config = await (await fetch(`${base}/api/config/firebase`)).json();
assert.match(config.authEmulatorHost ?? "", /^(localhost|127\.0\.0\.1):9099$/);
async function account(address) {
  const response = await fetch("http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  accounts.push(data.idToken);
  return data.idToken;
}
async function request(token, path, body, method = body ? "POST" : "GET") {
  return fetch(`${base}${path}`, {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
const first = await account(email);
const second = await account(`other-${email}`);
const folders = [];
const items = [];
try {
  assert.equal((await fetch(`${base}/api/folders`)).status, 401);
  for (const kind of ["decks", "shared", "media"]) {
    const response = await request(first, "/api/folders", { action: "create", kind, name: `Test ${kind}` });
    assert.equal(response.status, 201);
    folders.push((await response.json()).folder);
  }
  assert.equal((await request(first, "/api/folders", { action: "create", kind: "decks", name: "   " })).status, 400);
  assert.equal((await request(first, "/api/folders", { action: "move", kind: "decks", itemId: "../bad", folderId: null })).status, 400);
  assert.equal((await (await request(second, "/api/folders")).json()).folders.length, 0);
  const otherFolder = (await (await request(second, "/api/folders", { action: "create", kind: "decks", name: "Other owner" })).json()).folder;
  folders.push({ ...otherFolder, owner: second });
  assert.equal((await request(first, "/api/presentations", { title: "Invalid", folderId: otherFolder.id })).status, 400);
  for (const folder of folders.filter((entry) => !entry.owner)) {
    assert.equal((await request(second, "/api/folders", { action: "rename", id: folder.id, name: "Stolen" })).status, 404);
    assert.equal((await request(second, "/api/folders", { action: "delete", id: folder.id })).status, 404);
    assert.equal((await request(first, "/api/folders", { action: "rename", id: folder.id, name: `Renamed ${folder.kind}` })).status, 204);
    const path = folder.kind === "decks" ? "/api/presentations" : folder.kind === "shared" ? "/api/shared-slides" : "/api/media";
    let response;
    if (folder.kind === "media") {
      const form = new FormData();
      form.set("file", new File(['<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="green"/></svg>'], "folder-test.svg", { type: "image/svg+xml" }));
      form.set("folderId", folder.id);
      response = await fetch(`${base}${path}`, { method: "POST", headers: { Authorization: `Bearer ${first}` }, body: form });
    } else {
      response = await request(first, path, { title: "Folder test", markdown: "# Folder test", folderId: folder.id });
    }
    assert.equal(response.status, 201, await response.clone().text());
    const data = await response.json();
    const item = data.deck ?? data.slide ?? data.media;
    items.push({ path, id: item.id });
    assert.equal(item.folderId, folder.id);
    if (folder.kind === "decks") {
      assert.equal((await request(first, "/api/folders", { action: "move", kind: "decks", itemId: item.id, folderId: otherFolder.id })).status, 404);
      const saved = await request(first, `${path}/${item.id}`, { title: "Edited", markdown: "# Edited", presentationMinutes: 5, visibility: "private" }, "PUT");
      assert.equal(saved.status, 200);
      assert.equal((await saved.json()).deck.folderId, folder.id);
    }
    const wrongFolder = folders.find((other) => other.kind !== folder.kind);
    assert.equal((await request(first, "/api/folders", { action: "move", kind: folder.kind, itemId: item.id, folderId: wrongFolder.id })).status, 404);
    assert.equal((await request(second, "/api/folders", { action: "move", kind: folder.kind, itemId: item.id, folderId: null })).status, 404);
    assert.equal((await request(first, "/api/folders", { action: "move", kind: folder.kind, itemId: item.id, folderId: null })).status, 204);
    assert.equal((await request(first, "/api/folders", { action: "move", kind: folder.kind, itemId: item.id, folderId: folder.id })).status, 204);
    const listed = await (await request(first, path)).json();
    assert.equal((listed.decks ?? listed.slides ?? listed.media).find((entry) => entry.id === item.id).folderId, folder.id);
    assert.equal((await request(first, "/api/folders", { action: "delete", id: folder.id })).status, 204);
    const after = await (await request(first, path)).json();
    assert.equal((after.decks ?? after.slides ?? after.media).find((entry) => entry.id === item.id).folderId, null);
  }
  console.log("Folder integration checks passed: all three libraries, persistence, validation, isolation, movement and deletion.");
} finally {
  for (const item of items) await request(first, `${item.path}/${item.id}`, undefined, "DELETE");
  for (const folder of folders) await request(folder.owner ?? first, "/api/folders", { action: "delete", id: folder.id });
  for (const token of accounts) await fetch("http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:delete?key=demo-api-key", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }),
  });
}
