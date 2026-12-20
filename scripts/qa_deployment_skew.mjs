/* global fetch, localStorage, sessionStorage */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { URL, pathToFileURL } from "node:url";

const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const root = new URL("../", import.meta.url);
const marker = "__nusuk_recover";
const types = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".json": "application/json" };
let browser, output;
const builds = {};

before(async () => {
  output = await mkdtemp(join(tmpdir(), "nusuk-deployment-skew-"));
  for (const version of ["old", "current"]) {
    builds[version] = join(output, version);
    const args = ["node_modules/vite/bin/vite.js", "build", "--outDir", builds[version]];
    if (version === "old") args.push("--config", "scripts/fixtures/season-winners.vite.mjs");
    execFileSync(process.execPath, args, {
      cwd: root,
      env: { ...process.env, NUSUK_SEASON_STATUS: version === "old" ? "active" : "archived", VERCEL_ENV: "production" },
    });
  }
  browser = await chromium.launch(process.env.NUSUK_CHROME_CHANNEL ? { channel: process.env.NUSUK_CHROME_CHANNEL } : {});
});
after(async () => {
  await browser?.close();
  if (output) await rm(output, { recursive: true, force: true });
});

for (const [cachedEntry, freshDocument] of [[false, true], [true, true], [false, false], [true, false]]) {
  test(`${cachedEntry ? "lazy chunk" : "entry"} skew recovers at most once (fresh HTML: ${freshDocument})`, async t => {
    let upgraded = false;
    const navigations = [];
    const missingAssets = [];
    const server = createServer(async (request, response) => {
      const url = new URL(request.url, "http://localhost");
      const html = url.pathname === "/en/";
      const pathname = html ? "/en/index.html" : url.pathname;
      const fresh = url.searchParams.has(marker);
      if (upgraded && html) navigations.push(fresh);
      const old = !upgraded || (html && (!fresh || !freshDocument));
      // Isolate entry and winners-chunk skew while keeping shared runtime assets
      // available to the cached entry, even when archive mode changes their hashes.
      const sharedRuntime = pathname.startsWith("/assets/client-");
      try {
        const asset = await readFile(join(builds[old ? "old" : "current"], pathname))
          .catch(error => {
            if (!old && sharedRuntime && error.code === "ENOENT") return readFile(join(builds.old, pathname));
            throw error;
          });
        response.writeHead(200, {
          "Content-Type": types[extname(pathname)] ?? "application/octet-stream",
          "Cache-Control": !upgraded && cachedEntry && /\/index-[\w-]+\.js$/.test(pathname)
            ? "public, max-age=31536000, immutable" : "no-store",
        }).end(asset);
      } catch {
        if (upgraded && pathname.endsWith(".js")) missingAssets.push(pathname);
        response.writeHead(404, { "Cache-Control": "no-store" }).end();
      }
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const location = `http://127.0.0.1:${server.address().port}/en/?ref=returning#browser`;
    await page.goto(location);
    await page.getByText("Winner #55", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Tried", exact: true }).click();
    await page.getByRole("button", { name: /Change theme/ }).click();
    await page.evaluate(() => {
      sessionStorage.setItem("nusuk:analytics-consent:v1", "denied");
      localStorage.setItem("nusuk:feedback:nov-2026:v1", "dismissed");
    });
    const saved = () => ({
      history: localStorage.getItem("nusuk:history:nov-2026:v1"),
      theme: localStorage.getItem("nusuk:theme"),
      language: localStorage.getItem("nusuk:language:v1"),
      survey: localStorage.getItem("nusuk:feedback:nov-2026:v1"),
      consent: sessionStorage.getItem("nusuk:analytics-consent:v1"),
    });
    const beforeSkew = await page.evaluate(saved);
    assert.ok(beforeSkew.history);
    await page.goto("about:blank");
    upgraded = true;
    await page.goto(location).catch(error => {
      if (!error.message.includes("net::ERR_ABORTED")) throw error;
    });
    await page.waitForLoadState("load");
    if (freshDocument) {
      await page.locator("#winners-history-title").waitFor({ state: "attached" });
      await page.locator(".season-hero").waitFor();
      await page.waitForURL(location);
      await page.locator("#browser .code-list summary").click();
      await page.locator("#browser input[type=search]").waitFor();
    } else if (cachedEntry) {
      await page.locator("#browser h3").first().waitFor();
      assert.equal(await page.locator("#winners-title").count(), 0);
    } else {
      await page.waitForURL(url => url.searchParams.has(marker));
      await page.locator(".static-intro").waitFor();
    }
    assert.deepEqual(navigations, [false, true]);
    assert.equal(new Set(missingAssets).size, 1);
    assert.match(missingAssets[0], cachedEntry ? /\/Winners-.*\.js$/ : /\/index-.*\.js$/);
    assert.deepEqual(await page.evaluate(saved), beforeSkew);
    assert.deepEqual(errors, []);
  });
}

for (const prefix of ["index-", "Winners-"]) {
  test(`refreshes a cached 404 for the current ${prefix === "index-" ? "entry" : "winners chunk"}`, async t => {
    const assets = await readdir(join(builds.current, "assets"));
    const filename = assets.find(name => name.startsWith(prefix) && name.endsWith(".js"));
    assert.ok(filename, `Expected a built ${prefix} asset`);
    const asset = "/assets/" + filename;
    const requests = [];
    const pages = [];
    let failing = false;
    const server = createServer(async (request, response) => {
      const url = new URL(request.url, "http://localhost");
      if (url.pathname === "/en/") pages.push(url.searchParams.has(marker));
      const pathname = url.pathname === "/en/" ? "/en/index.html" : url.pathname;
      if (url.pathname === asset) {
        requests.push({ status: failing ? 404 : 200, cache: request.headers["cache-control"] });
        if (failing) {
          response.writeHead(404, {
            "Content-Type": "text/plain", "Cache-Control": "public, max-age=14400, must-revalidate",
          }).end("Asset not yet available");
          return;
        }
      }
      try {
        const body = await readFile(join(builds.current, pathname));
        response.writeHead(200, {
          "Content-Type": types[extname(pathname)] ?? "application/octet-stream",
          "Cache-Control": url.pathname === asset ? "public, max-age=31536000, immutable" : "no-store",
        }).end(body);
      } catch {
        response.writeHead(404, { "Cache-Control": "no-store" }).end();
      }
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const location = `http://127.0.0.1:${server.address().port}/en/?ref=returning#browser`;
    // Start on a same-origin static document without starting the app.
    await page.goto(location.replace("/en/?", "/en/winners/2026/index.html?"));
    await page.evaluate(() => {
      localStorage.setItem("nusuk:theme", "dark");
      sessionStorage.setItem("nusuk:analytics-consent:v1", "denied");
    });
    failing = true;
    // Use an actual HTTP response and Chrome's cache with no request routing.
    assert.equal(await page.evaluate(async path => (await fetch(path)).status, asset), 404);
    failing = false;
    assert.equal(await page.evaluate(async path => (await fetch(path)).status, asset), 404);
    assert.equal(requests.length, 1, "Chrome reused the 404 while the origin could serve 200");
    await page.goto(location);
    await page.locator("#winners-history-title").waitFor({ state: "attached" });
    await page.locator(".season-hero").waitFor();
    await page.locator("#browser .code-list summary").click();
    await page.locator("#browser input[type=search]").waitFor();
    await page.waitForURL(location);
    assert.deepEqual(pages, [false, true]);
    assert.deepEqual(requests.map(request => request.status), [404, 200]);
    assert.equal(requests[1].cache, "no-cache");
    assert.deepEqual(await page.evaluate(() => [
      localStorage.getItem("nusuk:theme"), sessionStorage.getItem("nusuk:analytics-consent:v1"),
    ]), ["dark", "denied"]);
  });
}
