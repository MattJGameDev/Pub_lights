// Two separate phones using the app against a local copy of Firebase.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const types = { html: "text/html", js: "text/javascript", css: "text/css" };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname.replace(/^\/$/, "/index.html");
  try {
    const body = await readFile(new URL(`..${path}`, import.meta.url));
    res.writeHead(200, { "content-type": types[path.split(".").pop()] ?? "text/plain" }).end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/?emulator`;
const DB = "http://localhost:8080/v1/projects/demo-pub-lights/databases/(default)/documents/people";
const admin = { authorization: "Bearer owner", "content-type": "application/json" };

const browser = await chromium.launch();
try {
  const phone = async (name) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 780 } });
    const page = await context.newPage();
    page.on("pageerror", (e) => { console.error(e); process.exitCode = 1; });
    await page.goto(url);
    await page.fill("#name", name);
    await page.click("#join button");
    await page.waitForSelector("#mine:not([hidden])");
    return page;
  };
  const dave = await phone("Dave");
  const bob = await phone("Bob");
  const row = (page, text) => page.locator("li").filter({ hasText: text });

  await row(bob, "Dave").waitFor();
  assert.equal(await row(bob, "Dave").innerText(), "Dave");
  await dave.click("#toggle");
  await bob.locator("li.lit").waitFor();
  assert.equal(await bob.locator("li.lit").innerText(), "Dave is currently jelking it...");
  assert.equal(await bob.locator("#status").innerText(), "1 at the pub");
  if (process.env.SHOT) await bob.screenshot({ path: process.env.SHOT });

  await dave.reload();
  await dave.getByText("Turn my light off").waitFor(); // name and light remembered

  await dave.click("#rename");
  await dave.fill("#name", "David");
  await dave.click("#join button");
  await bob.locator("li.lit", { hasText: "David" }).waitFor(); // renaming keeps the light on

  await dave.click("#toggle");
  await bob.locator("li.lit").waitFor({ state: "detached" });

  // A light left on for four hours counts as off.
  const { documents } = await (await fetch(DB, { headers: admin })).json();
  const david = documents.find((d) => d.fields.name.stringValue === "David");
  const setLitAt = (hoursAgo) => fetch(`http://localhost:8080/v1/${david.name}`, {
    method: "PATCH", headers: admin,
    body: JSON.stringify({ fields: { name: { stringValue: "David" },
      litAt: { timestampValue: new Date(Date.now() - hoursAgo * 3600_000).toISOString() } } }),
  });
  await setLitAt(2);
  await bob.locator("li.lit").waitFor();
  await setLitAt(4);
  await bob.locator("li.lit").waitFor({ state: "detached" });

  // The rules stop strangers reading, and stop people changing each other's lights.
  assert.equal((await fetch(DB)).status, 403);
  const { idToken, localId } = await (await fetch(
    "http://localhost:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x",
    { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).json();
  const write = (target, name) => fetch(target, {
    method: "PATCH", headers: { authorization: `Bearer ${idToken}`, "content-type": "application/json" },
    body: JSON.stringify({ fields: { name: { stringValue: name }, litAt: { nullValue: null } } }),
  }).then((r) => r.status);
  assert.equal(await write(`http://localhost:8080/v1/${david.name}`, "Hacked"), 403);
  assert.equal(await write(`${DB}/${localId}`, "x".repeat(21)), 403);
  assert.equal(await write(`${DB}/${localId}`, "Chris"), 200);

  // Remove me: only yourself, only after confirming, and you can rejoin.
  const remove = (target) => fetch(target, {
    method: "DELETE", headers: { authorization: `Bearer ${idToken}` } }).then((r) => r.status);
  assert.equal(await remove(`http://localhost:8080/v1/${david.name}`), 403);
  assert.equal(await remove(`${DB}/${localId}`), 200);
  if (process.env.SHOT) await dave.screenshot({ path: process.env.SHOT });
  dave.once("dialog", (d) => d.dismiss());
  await dave.click("#remove");
  assert.equal(await row(bob, "David").count(), 1);
  dave.once("dialog", (d) => d.accept());
  await dave.click("#remove");
  await row(bob, "David").waitFor({ state: "detached" });
  await dave.fill("#name", "Dave");
  await dave.click("#join button");
  await row(bob, "Dave").waitFor();

  // If a name is deleted by hand in Firebase, the entry is hidden and its owner is asked again.
  const daveDoc = (await (await fetch(DB, { headers: admin })).json()).documents
    .find((d) => d.fields.name.stringValue === "Dave");
  await fetch(`http://localhost:8080/v1/${daveDoc.name}`, {
    method: "PATCH", headers: admin, body: JSON.stringify({ fields: { litAt: { nullValue: null } } }) });
  await row(bob, "Dave").waitFor({ state: "detached" });
  assert.equal(await bob.locator("li").count(), 1);
  await dave.fill("#name", "Dave");
  await dave.click("#join button");
  await row(bob, "Dave").waitFor();
  console.log("All checks passed");
} finally {
  await browser.close();
  server.close();
}
