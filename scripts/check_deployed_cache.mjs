/* global fetch, console */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import process from "node:process";
import { URL } from "node:url";

const origin = new URL(process.argv[2] || "https://nusuk.abdallahgaber.dev").origin;
const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
const headers = secret ? { "x-vercel-protection-bypass": secret } : {};
const javaScript = /^(application|text)\/javascript$/;

async function check(path, expectedStatus, expectedType, strict = true) {
  const response = await fetch(new URL(path, origin), { headers, redirect: "manual" });
  const type = response.headers.get("content-type")?.split(";")[0];
  const cache = response.headers.get("cache-control") || "";
  console.log(`${response.status} ${path} | ${type || "no MIME"} | ${cache || "no Cache-Control"}`);
  assert.equal(response.status, expectedStatus, path);
  if (expectedType) assert.match(type || "", expectedType, path);
  assert.doesNotMatch(cache, /\bimmutable\b/i, path);
  assert.doesNotMatch(cache, /\b(?:s-)?max-age\s*=\s*"?[1-9]\d*/i, path);
  assert.match(cache, strict ? /\bno-store\b/i : /\b(?:no-store|no-cache|must-revalidate)\b/i, path);
  return response;
}

const html = await (await check("/en/", 200, /^text\/html$/)).text();
const js = html.match(/src="(\/assets\/index-[\w-]+\.js)"/)?.[1];
const css = html.match(/href="(\/assets\/index-[\w-]+\.css)"/)?.[1];
assert.ok(js && css, "Could not find deployed entry JavaScript and stylesheet");
const absent = randomBytes(4).toString("hex");
await Promise.all([
  check(js, 200, javaScript, false),
  check(css, 200, /^text\/css$/, false),
  check(`/assets/index-${absent}.js`, 404, null, false),
  check(`/assets/index-${absent}.css`, 404, null, false),
  check("/en/winners/2026/", 200, /^text\/html$/),
  check("/assets/index-C_CBndFM.js", 200, javaScript),
  check("/assets/Winners-CT5UDgfC.js", 200, javaScript),
]);
