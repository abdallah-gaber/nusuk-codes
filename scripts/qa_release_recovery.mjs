/* global localStorage, sessionStorage */
// Run with a previous production build and this hotfix build, using Active production settings.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve } from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { pathToFileURL, URL } from "node:url";

const { chromium, devices } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
  : "playwright");
const [previousBuild, hotfixBuild] = process.argv.slice(2).map(path => resolve(path));
assert.ok(previousBuild && hotfixBuild, "Pass a previous production build and the hotfix build.");
const { rewrites } = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const assets = await readdir(join(previousBuild, "assets"));
const asset = prefix => {
  const matches = assets.filter(name => name.startsWith(prefix) && name.endsWith(".js"));
  assert.equal(matches.length, 1, `Expected one previous ${prefix} asset.`);
  return "/assets/" + matches[0];
};
const oldEntry = asset("index-");
const oldWinners = asset("Winners-");

let browser;

before(async () => { browser = await chromium.launch({ channel: "chrome" }); });
after(async () => { await browser?.close(); });

for (const cachedEntry of [false, true]) {
  test(`previous HTML recovers with a ${cachedEntry ? "cached" : "missing"} entry script`, async t => {
    let upgraded = false;
    const legacyRequests = [];
    let staleDocuments = 0;
    const server = createServer(async (request, response) => {
      const url = new URL(request.url, "http://localhost");
      const freshNavigation = url.searchParams.has("__nusuk_recover");
      const documentPath = url.pathname === "/en/";
      const previous = !upgraded || (documentPath && !freshNavigation);
      const rewrite = rewrites.find(({ source }) => source === url.pathname);
      const pathname = previous && !documentPath ? url.pathname : rewrite?.destination ?? url.pathname;
      if (upgraded && documentPath && !freshNavigation) staleDocuments++;
      if (upgraded && [oldEntry, oldWinners].includes(url.pathname)) legacyRequests.push(url.pathname);
      try {
        const body = await readFile(join(previous ? previousBuild : hotfixBuild, pathname));
        response.writeHead(200, {
          "Content-Type": types[extname(pathname)] ?? "application/octet-stream",
          "Cache-Control": !upgraded && cachedEntry && url.pathname === oldEntry ? "max-age=3600" : "no-store",
        }).end(body);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const context = await browser.newContext({ ...devices["Pixel 7"], reducedMotion: "reduce" });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = `http://127.0.0.1:${server.address().port}/en/?ref=returning#browser`;
    await page.goto(url);
    await page.locator("#winners-title").waitFor({ state: "attached" });
    await page.getByRole("button", { name: "Tried", exact: true }).click();
    await page.getByRole("button", { name: /Change theme/ }).click();
    await page.evaluate(() => {
      sessionStorage.setItem("nusuk:analytics-consent:v1", "denied");
      localStorage.setItem("nusuk:feedback:nov-2026:v1", "dismissed");
    });
    const savedState = () => ({
      local: Object.fromEntries(Object.entries(localStorage).filter(([key]) => !key.includes("last-good"))),
      session: Object.fromEntries(Object.entries(sessionStorage)),
    });
    const beforeUpgrade = await page.evaluate(savedState);
    assert.ok(beforeUpgrade.local["nusuk:history:nov-2026:v1"]);
    // Keep both storage areas and the browser cache across the deployment.
    await page.goto("about:blank");
    upgraded = true;
    await page.goto(url);
    await page.getByText("Winner #40", { exact: true }).waitFor();
    assert.ok(await page.locator("#browser h3").first().isVisible());
    assert.equal(new URL(page.url()).searchParams.get("ref"), "returning");
    assert.equal(new URL(page.url()).hash, "#browser");
    assert.ok(new URL(page.url()).searchParams.has("__nusuk_recover"));
    assert.equal(staleDocuments, 1);
    assert.deepEqual(legacyRequests, [cachedEntry ? oldWinners : oldEntry]);
    assert.deepEqual(await page.evaluate(savedState), beforeUpgrade);
    assert.deepEqual(errors, []);
    if (process.env.RECOVERY_SCREENSHOTS) {
      await page.screenshot({ path: join(process.env.RECOVERY_SCREENSHOTS, `recovered-${cachedEntry}.png`) });
    }
  });
}
