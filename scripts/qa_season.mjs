/* global document, DOMParser, localStorage, innerWidth, window */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";
import { after, before, test } from "node:test";
import { URL, pathToFileURL } from "node:url";
import { fixtureArchive } from "./fixtures/season-winners.mjs";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
  : "playwright");
const origin = "https://nusuk.abdallahgaber.dev";
const root = new URL("../", import.meta.url);
const readJson = async (file) => JSON.parse(await readFile(new URL(file, root), "utf8"));
const { records } = await readJson("src/winners/data.json");
const { rewrites } = await readJson("vercel.json");
const manifest = await readJson("public/data/manifest.json");
const { codes } = await readJson("public" + manifest.snapshotUrl);
const historyKey = `nusuk:history:${manifest.season}:v1`;
const languageKey = "nusuk:language:v1";
const consentKey = "nusuk:analytics-consent:v1";
const types = { ".html": "text/html", ".xml": "application/xml", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const localeMatrix = {
  en: ["en", "ltr", "The 2026 Nusuk Challenge has come to a close", "View all winners", "Show fewer winners"],
  ar: ["ar-EG", "rtl", "اختُتم تحدي نسك لعام ٢٠٢٦", "عرض جميع الفائزين", "عرض عدد أقل من الفائزين"],
  id: ["id-ID", "ltr", "Tantangan Nusuk 2026 telah berakhir", "Lihat semua pemenang", "Tampilkan lebih sedikit pemenang"],
  ur: ["ur-PK", "rtl", "نسک چیلنج 2026 اختتام پذیر ہو گیا", "تمام فاتحین دیکھیں", "کم فاتحین دکھائیں"],
};
const screenshotDir = process.env.SEASON_QA_SCREENSHOTS && path.resolve(process.env.SEASON_QA_SCREENSHOTS);
const seoScreenshotDir = process.env.SEO_QA_SCREENSHOTS && path.resolve(process.env.SEO_QA_SCREENSHOTS);

let output, browser;
const builds = {};

before(async () => {
  output = await mkdtemp(path.join(tmpdir(), "nusuk-season-"));
  if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
  if (seoScreenshotDir) await mkdir(seoScreenshotDir, { recursive: true });
  for (const mode of ["active", "archived", "fixture"]) {
    const dir = path.join(output, mode);
    const args = ["node_modules/vite/bin/vite.js", "build", "--outDir", dir];
    if (mode === "fixture") args.push("--config", "scripts/fixtures/season-winners.vite.mjs");
    execFileSync(process.execPath, args, {
      cwd: root,
      env: {
        ...process.env, NUSUK_SEASON_STATUS: mode === "active" ? "active" : "archived", VERCEL_ENV: "production",
        VITE_GA_MEASUREMENT_ID: "G-SEASONTEST", VITE_GA_MANUAL_EVENTS_ONLY: "true",
      },
      stdio: "pipe",
    });
    builds[mode] = dir;
  }
  browser = await chromium.launch({ channel: "chrome" });
});

after(async () => {
  await browser?.close();
  if (output) await rm(output, { recursive: true, force: true });
});

async function openPage(t, dir, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 320, height: 720 },
    reducedMotion: "reduce",
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: consentKey, value: "denied" }] }] },
    ...options,
  });
  t.after(() => context.close());
  context.setDefaultTimeout(8000);
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const pathname = rewrites.find(({ source }) => source === url.pathname)?.destination ??
      (url.pathname === "/" ? "/index.html" : url.pathname);
    const root = builds[dir()];
    const file = path.resolve(root, "." + pathname);
    if (!file.startsWith(root + path.sep)) return route.abort();
    try {
      await route.fulfill({ body: await readFile(file), contentType: types[path.extname(file)] || "application/octet-stream" });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
  return context.newPage();
}

const languageRoutes = ["ar", "en", "id", "ur"];
const campaign = "?utm_source=instagram&utm_medium=social&utm_campaign=instagram_community&ref=two%20words";

for (const mode of ["active", "archived"]) {
  for (const language of languageRoutes) {
    test(`${mode} ${language}: explicit locale paths keep their language, campaign URL and SEO metadata`, async (t) => {
      const [savedLanguage, browserLanguage] = languageRoutes.filter(other => other !== language);
      const page = await openPage(t, () => mode, { locale: localeMatrix[browserLanguage][0] });
      await page.addInitScript(({ key, saved }) => localStorage.setItem(key, saved), { key: languageKey, saved: savedLanguage });
      const canonical = `${origin}/${language}/`;
      const alternates = languageRoutes.map(lang => [lang, `${origin}/${lang}/`]).concat([["x-default", origin + "/"]]);
      const localeLinks = languageRoutes.map(lang => [lang, `/${lang}/`]);

      for (const suffix of ["/", "", "/index.html"]) {
        const url = `${origin}/${language}${suffix}${campaign}#browser`;
        const response = await page.goto(url);
        assert.equal(response.status(), 200);
        const source = await response.text();
        const selector = page.locator(".language-select select");
        await selector.waitFor();
        assert.equal(await selector.inputValue(), language);
        assert.equal(page.url(), url);
        await page.waitForFunction(({ key, lang }) => localStorage.getItem(key) === lang, { key: languageKey, lang: language });
        assert.equal(await page.locator(".season-hero").count(), mode === "archived" ? 1 : 0);

        const { staticHead, renderedHead, staticLinks } = await page.evaluate((html) => {
          const initial = new DOMParser().parseFromString(html, "text/html");
          const metadata = page => ({
            lang: page.documentElement.lang,
            dir: page.documentElement.dir,
            title: page.title,
            description: page.querySelector('meta[name="description"]')?.getAttribute("content"),
            canonical: [...page.querySelectorAll('link[rel="canonical"]')].map(link => link.href),
            alternates: [...page.querySelectorAll('link[rel="alternate"][hreflang]')].map(link => [link.hreflang, link.href]),
            socialUrl: page.querySelector('meta[property="og:url"]')?.getAttribute("content"),
            schema: JSON.parse(page.querySelector('script[type="application/ld+json"]').textContent),
            robots: page.querySelector('meta[name="robots"]')?.getAttribute("content"),
          });
          return {
            staticHead: metadata(initial),
            renderedHead: metadata(document),
            staticLinks: [...initial.querySelectorAll(".static-intro nav a")].map(link => [link.lang, link.getAttribute("href")]),
          };
        }, source);
        assert.deepEqual(renderedHead, staticHead);
        assert.equal(staticHead.lang, language);
        assert.equal(staticHead.dir, localeMatrix[language][1]);
        assert(staticHead.title);
        assert(staticHead.description);
        assert.deepEqual(staticHead.canonical, [canonical]);
        assert.deepEqual(staticHead.alternates, alternates);
        assert.equal(staticHead.socialUrl, canonical);
        assert.equal(staticHead.schema.url, canonical);
        assert.equal(staticHead.schema.inLanguage, language);
        assert.equal(staticHead.robots, undefined);
        assert.deepEqual(staticLinks, localeLinks);

        const links = page.locator("footer nav a[lang]");
        assert.deepEqual(await links.evaluateAll(items => items.map(link => [link.lang, link.getAttribute("href")])), localeLinks);
        assert.equal(await links.filter({ visible: true }).count(), 4);
        assert.equal(await page.locator('footer a[lang][aria-current="page"]').getAttribute("lang"), language);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
    });
  }
}

for (const [mode, language, colorScheme, viewport] of [
  ["active", "en", "light", { width: 1280, height: 800 }],
  ["archived", "ar", "dark", { width: 320, height: 720 }],
]) {
  test(`${mode}: footer links are keyboard accessible and switching preserves Instagram attribution and the fragment`, async (t) => {
    const page = await openPage(t, () => mode, { colorScheme, viewport });
    await page.goto(`${origin}/${language}/index.html${campaign}#browser`);
    const links = page.locator("footer nav a[lang]");
    await links.first().focus();
    await page.keyboard.press("Tab");
    const english = links.filter({ hasText: /^English$/ });
    assert(await english.evaluate(link => link === document.activeElement && link.matches(":focus-visible")));
    if (seoScreenshotDir) {
      await page.locator("footer").screenshot({ path: path.join(seoScreenshotDir, `${mode}-${language}-footer.png`) });
    }
    await page.keyboard.press("Tab");
    const indonesian = links.filter({ hasText: /^Bahasa Indonesia$/ });
    assert(await indonesian.evaluate(link => link === document.activeElement));
    await page.keyboard.press("Enter");
    await page.waitForURL(`${origin}/id/${campaign}#browser`);
    await indonesian.and(page.locator('[aria-current="page"]')).waitFor();
    assert.equal(await page.locator(".language-select select").inputValue(), "id");
    assert(await indonesian.evaluate(link => link === document.activeElement));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), consentKey), "denied");
  });
}

async function assertWinnerRows(winners, expected, locale) {
  const rows = await winners.locator("li:visible").evaluateAll((items) => items.map(item => ({
    name: item.querySelector("bdi")?.textContent,
    date: item.querySelector("time")?.dateTime,
    flag: item.querySelector(".winner-meta [aria-hidden]")?.textContent.trim(),
    numberLabel: item.querySelector(".winner-number")?.textContent,
    source: item.querySelector("a")?.href,
  })));
  assert.equal(rows.length, expected.length);
  for (const [index, row] of rows.entries()) {
    const record = expected[index];
    assert.equal(row.name, record.displayName);
    assert.equal(row.source, record.announcementUrl);
    assert.equal(row.date, record.announcedOn || undefined);
    assert.equal(row.flag, record.country && String.fromCodePoint(...[...record.country].map(letter => letter.charCodeAt(0) + 127397)));
    assert.equal(Boolean(row.numberLabel), record.winnerOrdinal !== undefined);
    if (record.winnerOrdinal !== undefined) assert(row.numberLabel.includes(record.winnerOrdinal.toLocaleString(locale)));
  }
}

async function assertHeroStats(page, expected, locale) {
  const countries = new Set(expected.map(record => record.country).filter(Boolean));
  const values = await page.locator(".season-stats dd").allTextContents();
  assert.deepEqual(values, [expected.length.toLocaleString(locale), manifest.codeCount.toLocaleString(locale), countries.size.toLocaleString(locale)]);
}

function ordered(records) {
  return records.toSorted((a, b) =>
    (b.announcedOn ?? "").localeCompare(a.announcedOn ?? "") ||
    (b.winnerOrdinal ?? 0) - (a.winnerOrdinal ?? 0) ||
    a.id.localeCompare(b.id));
}

for (const [language, [locale, dir, title, viewAll, showFewer]] of Object.entries(localeMatrix)) {
  test(`${language}: Active → Archived → Active preserves the route, privacy choice and history`, async (t) => {
    let mode = "active";
    const page = await openPage(t, () => mode);
    const url = `${origin}/${language}/?season=archived#browser`;
    const activeResponse = await page.goto(url);
    assert.equal(activeResponse.status(), 200);
    const activeHtml = await activeResponse.text();
    assert(!activeHtml.includes(title));
    await page.locator(".copy-code").waitFor();
    await page.locator(".winners-banner").waitFor();
    assert.equal(await page.locator(".season-hero").count(), 0);
    const initial = await page.locator("#browser .code").textContent();
    await page.locator(".next-code").click();
    const current = await page.locator("#browser .code").textContent();
    assert.notEqual(current, initial);
    const readProgress = () => page.evaluate((key) => localStorage.getItem(key), historyKey);
    const progress = await readProgress();
    assert.equal(JSON.parse(progress).current, current);

    mode = "archived";
    const response = await page.reload();
    assert.equal(response.status(), 200);
    const html = await response.text();
    assert(html.includes(title));
    assert(html.includes(`rel="canonical" href="${origin}/${language}/"`));
    assert.equal((html.match(/hreflang=/g) || []).length, 5);
    assert.equal(await page.locator("html").getAttribute("lang"), language);
    assert.equal(await page.locator("html").getAttribute("dir"), dir);
    assert.equal(await page.locator(".season-hero h2").textContent(), title);
    await assertHeroStats(page, records, locale);
    assert.equal(await page.locator(".season-hero .winners-confetti").count(), 0);
    const footerReference = page.locator(".closing a.season-official-reference");
    assert.equal(await footerReference.getAttribute("href"), "https://www.nusuk.sa/");
    assert.equal(await page.locator(".closing .primary, a[href='https://services.nusuk.sa/app']").count(), 0);
    assert((await page.locator(".season-farewell").textContent()).length > 10);
    assert.equal(await page.locator("dialog[open], .winners-banner, .next-code, a[href*='?p=27']").count(), 0);
    assert.equal(await page.locator(".consent-banner").count(), 0);
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), consentKey), "denied");
    await page.locator("header .privacy-link").click();
    assert.equal(await page.locator("#analytics-preferences").getAttribute("open"), "");
    assert.equal(await page.locator(".preference-actions button").count(), 2);
    assert.equal(await page.locator(".season-hero .primary").getAttribute("href"), `/${language}/winners/2026/`);
    await page.locator(".season-hero a[href='#browser']").press("Enter");
    await page.locator(".progress-card summary").click();
    assert.equal(await page.locator(".season-feedback").count(), 0);
    await page.locator("footer a[href='#winners-history']").press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "winners-history");
    const winners = page.locator(".season-winners");
    await winners.locator("h2 span").waitFor();
    assert.equal(await winners.locator("h2 span").textContent(), records.length.toLocaleString(locale));
    const expected = ordered(records);
    await assertWinnerRows(winners, expected.slice(0, 5), locale);
    if (expected.length > 5) {
      const action = winners.locator("summary");
      assert.equal(await action.innerText(), viewAll);
      await action.press("Enter");
      await assertWinnerRows(winners, expected, locale);
      assert.equal(await action.innerText(), showFewer);
      assert.equal(await action.evaluate(element => element === document.activeElement), true);
      await action.press("Space");
      await assertWinnerRows(winners, expected.slice(0, 5), locale);
    }

    await page.locator(".season-hero a[href='#browser']").click();
    await page.locator("#browser summary").click();
    await page.locator("#code-search").fill(codes[0].code);
    const result = page.locator("#code-results li");
    await result.waitFor();
    assert.equal(await result.textContent(), codes[0].code);
    assert.equal(await result.locator("button, a").count(), 0);
    assert.equal(await readProgress(), progress);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

    mode = "active";
    await page.reload();
    await page.locator(".copy-code").waitFor();
    assert.equal(await page.locator("#browser .code").textContent(), current);
    assert.equal(await readProgress(), progress);
  });

  test(`${language}: 55-winner archive stays compact and expands without horizontal overflow`, async (t) => {
    const page = await openPage(t, () => "fixture", { colorScheme: "dark" });
    await page.goto(`${origin}/${language}/`);
    const winners = page.locator(".season-winners");
    const action = winners.locator("summary");
    await action.waitFor();
    assert.equal(await action.innerText(), viewAll);
    const expected = ordered(fixtureArchive.records);
    await assertHeroStats(page, expected, locale);
    assert.equal(await winners.locator("h2 span").textContent(), expected.length.toLocaleString(locale));
    await assertWinnerRows(winners, expected.slice(0, 5), locale);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await action.evaluate(element => element.getBoundingClientRect().height >= 44));
    await action.press("Enter");
    await assertWinnerRows(winners, expected, locale);
    const lastAnnouncement = winners.locator("li").last().getByRole("link");
    await lastAnnouncement.focus();
    assert(await lastAnnouncement.evaluate(element => element === document.activeElement));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await action.innerText(), showFewer);
    await action.press("Space");
    await assertWinnerRows(winners, expected.slice(0, 5), locale);
  });
}

test("finale confetti fills the hero, plays once, and removes itself without resizing the hero", async (t) => {
  const page = await openPage(t, () => "archived", {
    viewport: { width: 1200, height: 900 }, reducedMotion: "no-preference",
  });
  await page.goto(`${origin}/en/`);
  const hero = page.locator(".season-hero");
  const confetti = hero.locator(".winners-confetti--finale");
  await confetti.waitFor();
  const bounds = await hero.boundingBox();
  const dimensions = await confetti.evaluate((layer) => {
    const style = document.defaultView.getComputedStyle(layer);
    return { width: layer.getBoundingClientRect().width, duration: style.animationDuration,
      iterations: style.animationIterationCount, interactive: style.pointerEvents };
  });
  assert(dimensions.width >= bounds.width - 2);
  assert.equal(dimensions.duration, "3.4s");
  assert.equal(dimensions.iterations, "1");
  assert.equal(dimensions.interactive, "none");
  assert.equal(await confetti.getAttribute("aria-hidden"), "true");
  assert(await confetti.locator(".winners-confetti-piece").count() > 32);
  await confetti.waitFor({ state: "detached" });
  assert.deepEqual(await hero.boundingBox(), bounds);
  await page.locator(".language-select select").selectOption("id");
  assert.equal(await confetti.count(), 0);
});

test("switching to reduced motion stops the finale for the current visit", async (t) => {
  const page = await openPage(t, () => "archived", { reducedMotion: "no-preference" });
  await page.goto(`${origin}/ar/`);
  const confetti = page.locator(".season-hero .winners-confetti");
  await confetti.waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await confetti.waitFor({ state: "detached" });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.equal(await confetti.count(), 0);
});

if (screenshotDir) {
  for (const shot of [
    { language: "ar", colorScheme: "dark", viewport: { width: 390, height: 844 }, motion: true, name: "archived-arabic-mobile-dark" },
    { language: "en", colorScheme: "light", viewport: { width: 1200, height: 900 }, name: "archived-english-desktop-expanded" },
  ]) {
    test(`capture ${shot.name}`, async (t) => {
      const { language, name, colorScheme, viewport, motion } = shot;
      const page = await openPage(t, () => "archived", { colorScheme, viewport, reducedMotion: motion ? "no-preference" : "reduce" });
      await page.goto(`${origin}/${language}/`);
      const archive = page.locator(".season-winners");
      await archive.locator("h2 span").waitFor();
      if (language === "en" && records.length > 5) await archive.locator("summary").click();
      await page.evaluate(async () => {
        await document.fonts.ready;
        document.activeElement?.blur();
        document.documentElement.scrollTop = 0;
      });
      if (motion) {
        await page.locator(".winners-confetti--finale").evaluate(layer => {
          for (const animation of layer.getAnimations({ subtree: true })) {
            animation.pause();
            animation.currentTime = 1_000;
          }
        });
      }
      const { x, y, width, height } = await archive.boundingBox();
      const left = Math.max(0, Math.floor(x - 24));
      await page.screenshot({
        path: path.join(screenshotDir, name + ".png"),
        animations: motion ? "allow" : "disabled",
        fullPage: true,
        clip: { x: left, y: 0, width: Math.min(viewport.width - left, Math.ceil(width + 48)), height: Math.ceil(y + height + 12) },
      });
    });
  }
}

for (const mode of ["active", "archived"]) for (const language of languageRoutes) {
  test(`channel placement ${mode} ${language}`, async (t) => {
    const page = await openPage(t, () => mode, { viewport: { width: language === "en" ? 1280 : 390, height: 844 } });
    await page.addInitScript(() => {
      document.addEventListener("click", event => {
        if (event.target.closest?.(".channel-cta a")) event.preventDefault();
      });
    });
    await page.goto(`${origin}/${language}/`);
    const cta = page.locator(".channel-cta");
    await cta.waitFor();
    assert.equal(await cta.locator("a").getAttribute("rel"), "noopener noreferrer");
    if (mode === "active") {
      const copy = page.locator(".copy-code");
      const next = page.locator(".next-code");
      await next.waitFor();
      const ctaBox = await cta.boundingBox();
      for (const control of [copy, next]) {
        const { y, height } = await control.boundingBox();
        assert(y + height <= Math.min(ctaBox.y, 844));
      }
    } else {
      assert.equal(await cta.locator("a.secondary").count(), 1);
    }
    const channelClicks = () => page.evaluate(() => Array.from(window.dataLayer || [])
      .filter(command => command[1] === "next_season_channel_click").map(command => command[2]));
    await cta.locator("a").click();
    assert.deepEqual(await channelClicks(), []);
    await page.locator("header .privacy-link").click();
    await page.locator("#analytics-preferences button").first().click();
    await cta.locator("a").click();
    assert.deepEqual(await channelClicks(), [{
      locale: language, season_status: mode, cta_placement: mode === "active" ? "code_browser" : "finale",
    }]);
    if (process.env.CHANNEL_SCREENSHOTS && ["ar","en"].includes(language)) {
      await mkdir(process.env.CHANNEL_SCREENSHOTS, {recursive:true});
      await cta.scrollIntoViewIfNeeded();
      await page.screenshot({path:path.join(process.env.CHANNEL_SCREENSHOTS, mode+"-"+language+".png")});
    }
  });
}

for (const mode of ["active","archived"]) for (const language of languageRoutes) {
  test(`permanent archive ${mode} ${language} without JavaScript`, async (t) => {
    const page = await openPage(t, () => mode, {javaScriptEnabled:false, viewport:{width:language === "ar" ? 390 : 1280,height:844}});
    const url = `${origin}/${language}/winners/2026/`;
    const res = await page.goto(url);
    assert.equal(res.status(),200);
    assert((await page.title()).includes(await page.locator("h1").innerText()));
    assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"),url);
    assert.equal(await page.locator('link[rel="alternate"]').count(),5);
    assert.deepEqual((await page.locator("li a").evaluateAll(as => as.map(a => a.href))).sort(),records.map(w => w.announcementUrl).sort());
    assert.equal(await page.locator(".archive-winner-name").count(),records.length);
    assert.equal(await page.locator(".channel-cta a").count(),1);
    const expectedCountries = new Map();
    for (const { country } of records) if (country) expectedCountries.set(country, (expectedCountries.get(country) || 0) + 1);
    const countryCounts = await page.locator(".country-summary li").evaluateAll(rows =>
      rows.map(row => [row.dataset.country, row.querySelector("strong").textContent]));
    assert.deepEqual(new Map(countryCounts), new Map(Array.from(expectedCountries, ([country, count]) =>
      [country, count.toLocaleString(localeMatrix[language][0])])));
    assert.equal(await page.locator(".season-stats dd").first().textContent(), records.length.toLocaleString(localeMatrix[language][0]));
    if (mode === "active" && process.env.ARCHIVE_SCREENSHOTS && ["ar","en"].includes(language)) {
      await mkdir(process.env.ARCHIVE_SCREENSHOTS,{recursive:true});
      await page.screenshot({path:path.join(process.env.ARCHIVE_SCREENSHOTS,language+".png")});
    }
  });
}

for (const language of languageRoutes) test(`freshness and sources ${language}`, async t => {
  const page = await openPage(t, () => "active", {viewport:{width:language === "en" ? 1280 : 390,height:844}});
  await page.clock.setFixedTime(new Date(Date.parse(manifest.generatedAt) + 9*86400000));
  await page.goto(`${origin}/${language}/`);
  const note = page.locator(".official-note");
  await note.locator("summary").waitFor();
  assert.equal(await note.locator(".official-help").isVisible(), false);
  assert(await page.locator(".freshness a[href='#sources']").isVisible());
  await note.locator("summary").press("Enter");
  assert(await note.locator(".official-help").isVisible());
  await note.locator(".trust-link").click();
  assert(page.url().endsWith("#sources"));
  await page.locator(".source-detail bdi").waitFor();
  await page.locator(".freshness-age").waitFor();
  assert.equal(await page.locator(".freshness time").getAttribute("datetime"), manifest.generatedAt);
  assert.equal(await page.locator(".banner").count(), 0);
  assert((await page.locator(".channel-cta").boundingBox()).y < (await page.locator(".freshness").boundingBox()).y);
  if (process.env.FRESH_SCREENSHOTS && ["ar","en"].includes(language)) {
    await mkdir(process.env.FRESH_SCREENSHOTS,{recursive:true});
    await page.screenshot({path:path.join(process.env.FRESH_SCREENSHOTS,language+".png")});
  }
});

const promptEvents = page => page.evaluate(() => Array.from(window.dataLayer || [])
  .filter(command => String(command[1]).startsWith("season_feedback"))
  .map(command => [command[1], command[2]]));

for (const language of languageRoutes) test(`season survey ${language}`, async t => {
  const page = await openPage(t, () => "active", {
    viewport: { width: language === "en" ? 1280 : 390, height: 844 },
    permissions: ["clipboard-write"],
  });
  await page.goto(`${origin}/${language}/`);
  const copy = page.locator(".copy-code");
  const notice = page.locator(".code-notice");
  const prompt = page.locator(".season-feedback");
  await copy.waitFor();
  assert.equal(await prompt.count(), 0);
  await copy.click();
  await notice.filter({ hasText: /\S/ }).waitFor();
  await copy.click();
  assert.equal(await prompt.count(), 0);
  await page.locator(".next-code").click();
  await copy.click();

  const open = prompt.locator(".feedback-open");
  const form = prompt.locator("form");
  await open.waitFor();
  assert.equal(await open.getAttribute("aria-expanded"), "false");
  assert.equal(await form.isVisible(), false);
  assert.equal(await page.locator("[role=dialog][open], dialog[open]").count(), 0);
  await open.press("Enter");
  await form.locator('[value="one_or_two"]').check();
  await form.locator('[value="community_reports"]').check();
  assert(await form.locator('[type="submit"]').isDisabled());
  assert.deepEqual(await promptEvents(page), []);
  await form.locator(".privacy-link").click();
  await page.locator("#analytics-preferences button").first().click();
  await prompt.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => Array.from(window.dataLayer || []).some(command => command[1] === "season_feedback_prompt_view"));
  await open.click();
  await open.click();
  await form.locator('[type="submit"]').click();
  assert.deepEqual(await promptEvents(page), [
    ["season_feedback_prompt_view", {locale:language}],
    ["season_feedback_prompt_open", {locale:language}],
    ["season_feedback", {locale:language,key_outcome:"one_or_two",future_preference:"community_reports"}],
  ]);
  assert(await prompt.getByRole("status").evaluate(status => document.activeElement === status));
  await page.reload();
  await page.locator("#analytics-preferences").waitFor();
  assert.equal(await prompt.count(), 0);
});

test("season survey outbound eligibility and durable dismissal", async t => {
  const page = await openPage(t, () => "active", {
    storageState: { cookies: [], origins: [{ origin, localStorage: [{ name: consentKey, value: "granted" }] }] },
  });
  await page.addInitScript(() => {
    document.addEventListener("click", event => {
      if (event.target.closest?.(".official-action")) event.preventDefault();
    });
  });
  await page.goto(origin + "/en/");
  const prompt = page.locator(".season-feedback");
  await page.locator(".official-action").click();
  assert.equal(await prompt.count(), 0);
  await page.locator(".next-code").click();
  await page.locator(".official-action").click();
  await prompt.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => Array.from(window.dataLayer || []).some(command => command[1] === "season_feedback_prompt_view"));
  await prompt.locator(".feedback-dismiss").press("Enter");
  assert.deepEqual(await promptEvents(page), [
    ["season_feedback_prompt_view", {locale:"en"}],
    ["season_feedback_prompt_dismiss", {locale:"en"}],
  ]);
  assert(await page.locator(".progress-card summary").evaluate(summary => document.activeElement === summary));
  await page.reload();
  await page.locator(".official-action").click();
  await page.locator(".next-code").click();
  await page.locator(".official-action").click();
  assert.equal(await prompt.count(), 0);
});

for (const language of languageRoutes) {
  for (const width of [390, 1280]) for (const colorScheme of ["light", "dark"]) {
    for (const reducedMotion of ["reduce", "no-preference"]) {
      test(`closure matrix ${language} ${width} ${colorScheme} ${reducedMotion}`, async (t) => {
        const viewport = { width, height: 900 };
        const page = await openPage(t, () => "archived", { viewport, colorScheme, reducedMotion });
        const home = `${origin}/${language}/`;
        const permanent = home + "winners/2026/";
        await page.goto(home);
        await page.locator(".season-stats").waitFor();
        await assertHeroStats(page, records, localeMatrix[language][0]);
        assert.equal(await page.locator("html").getAttribute("dir"), localeMatrix[language][1]);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await page.locator(".copy-code, .next-code").count(), 0);
        assert.equal(await page.locator(".season-hero .winners-confetti").count(), reducedMotion === "reduce" ? 0 : 1);
        await page.locator("header .privacy-link").click();
        assert.equal(await page.locator('a[href="https://www.cloudflare.com/privacypolicy/"]').count(), 1);

        const cta = page.locator(".channel-cta a");
        const channel = await cta.getAttribute("href");
        assert(channel?.startsWith("https://whatsapp.com/channel/"));
        assert.equal(await cta.getAttribute("rel"), "noopener noreferrer");
        if (process.env.CLOSURE_SCREENSHOTS &&
          ((language === "ar" && width === 390 && colorScheme === "dark") ||
           (language === "en" && width === 1280 && colorScheme === "light")) &&
          reducedMotion === "reduce") {
          await mkdir(process.env.CLOSURE_SCREENSHOTS, { recursive: true });
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: path.join(process.env.CLOSURE_SCREENSHOTS, language + ".png") });
        }

        await page.locator(`footer a[href="/${language}/winners/2026/"]`).click();
        assert.equal(page.url(), permanent);
        assert.equal(await page.locator(".archive-winner-name").count(), records.length);
        assert.equal(await page.locator(".channel-cta a").getAttribute("href"), channel);
        assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), permanent);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const sitemap = await page.goto(origin + "/sitemap.xml");
        assert.equal(sitemap.status(), 200);
        const xml = await sitemap.text();
        for (const lang of languageRoutes) assert(xml.includes(`<loc>${origin}/${lang}/winners/2026/</loc>`));
      });
    }
  }
}


if (process.env.REFINEMENT_SCREENSHOTS) for (const language of ["ar", "en"]) {
  test(`refinement screenshots ${language}`, async t => {
    const dir = process.env.REFINEMENT_SCREENSHOTS;
    await mkdir(dir, { recursive: true });
    const options = {
      colorScheme: language === "ar" ? "dark" : "light",
      viewport: { width: language === "ar" ? 390 : 1120, height: 1000 },
      permissions: ["clipboard-write"],
    };
    let mode = "active";
    const page = await openPage(t, () => mode, options);
    await page.clock.setFixedTime(new Date(Date.parse(manifest.generatedAt) + 9 * 86400000));
    await page.goto(`${origin}/${language}/`);
    await page.locator(".code").waitFor();
    await page.screenshot({ path: path.join(dir, `active-${language}.png`) });
    await page.locator(".copy-code").click();
    await page.locator(".code-notice").filter({ hasText: /\S/ }).waitFor();
    await page.locator(".next-code").click();
    await page.locator(".copy-code").click();
    await page.locator(".season-feedback").screenshot({ path: path.join(dir, `survey-prompt-${language}.png`) });
    await page.locator(".feedback-open").click();
    await page.locator(".season-feedback").screenshot({ path: path.join(dir, `survey-open-${language}.png`) });
    await page.locator(".freshness").screenshot({ path: path.join(dir, `freshness-${language}.png`) });
    mode = "archived";
    await page.reload();
    await page.locator(".season-stats").waitFor();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(dir, `archived-home-${language}.png`) });
    await page.goto(`${origin}/${language}/winners/2026/`);
    await page.locator(".country-summary").waitFor();
    await page.screenshot({ path: path.join(dir, `permanent-winners-${language}.png`) });
    await page.locator(".archive-winner-list li").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(dir, `winners-list-${language}.png`) });
  });
}


const compactShots = process.env.COMPACT_SCREENSHOTS;
const baselineBuild = process.env.COMPACT_BASELINE_BUILD;
for (const language of languageRoutes) {
  test(`compact safety note ${language} preserves disclosure and surfaces retention on mobile`, async t => {
    const options = { viewport: { width: 390, height: 844 }, colorScheme: language === "ar" ? "dark" : "light",
      permissions: ["clipboard-write"] };
    const capture = compactShots && ["ar", "en"].includes(language);
    const url = `${origin}/${language}/`;
    async function engage(page) {
      await page.goto(url);
      await page.locator(".winners-banner").waitFor();
      await page.locator(".copy-code").click();
      await page.locator(".code-notice").filter({ hasText: /\S/ }).waitFor();
      await page.locator(".next-code").click();
      await page.locator(".copy-code").click();
      await page.locator(".season-feedback").waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      const channel = await page.locator(".channel-cta").boundingBox();
      const survey = await page.locator(".season-feedback").boundingBox();
      return { channel, survey };
    }

    const page = await openPage(t, () => "active", options);
    const updated = await engage(page);
    assert(updated.channel.y + updated.channel.height <= options.viewport.height);
    assert(updated.survey.y >= updated.channel.y + updated.channel.height);
    if (capture) assert(updated.survey.y < options.viewport.height);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const note = page.locator(".official-note");
    const toggle = note.locator("summary");
    const openNusuk = page.locator(".official-action");
    assert.equal(await openNusuk.getAttribute("aria-describedby"), "official-summary");
    assert.equal(await note.locator(".official-help").isVisible(), false);

    if (capture) {
      await mkdir(compactShots, { recursive: true });
      await page.screenshot({ path: path.join(compactShots, `mobile-${language}.png`) });
    }
    if (baselineBuild) {
      builds.baseline = baselineBuild;
      const baseline = await openPage(t, () => "baseline", options);
      const previous = await engage(baseline);
      assert(updated.channel.y < previous.channel.y);
      assert(updated.survey.y < previous.survey.y);
      t.diagnostic(`WhatsApp y=${Math.round(previous.channel.y)} → ${Math.round(updated.channel.y)}; survey y=${Math.round(previous.survey.y)} → ${Math.round(updated.survey.y)} CSS px`);
      if (capture) await baseline.screenshot({ path: path.join(compactShots, `before-${language}.png`) });
    }
    await toggle.press("Space");
    assert(await note.locator(".official-help").isVisible());
    assert.equal(await note.getAttribute("open"), "");
    assert.equal(await note.locator(".trust-link").getAttribute("href"), "#sources");
    if (capture) await page.locator("#browser").screenshot({ path: path.join(compactShots, `expanded-note-${language}.png`) });
    await toggle.press("Enter");
    assert.equal(await note.locator(".official-help").isVisible(), false);
    assert(await page.locator(".freshness a[href='#sources']").isVisible());
  });

  test(`country summary proportional bars ${language} on both archive surfaces`, async t => {
    const page = await openPage(t, () => "archived", { viewport: { width: 390, height: 844 },
      colorScheme: language === "ar" ? "dark" : "light", reducedMotion: "reduce" });
    const home = `${origin}/${language}/`;
    const expected = new Map();
    for (const { country } of records) if (country) expected.set(country, (expected.get(country) || 0) + 1);
    const peak = Math.max(...expected.values());
    const capture = compactShots && ["ar", "en"].includes(language);
    for (const [surface, url, list] of [
      ["archived-home", home, ".season-winners"],
      ["permanent", home + "winners/2026/", ".archive-winner-list"],
    ]) {
      await page.goto(url);
      const summary = page.locator("#archive-countries");
      await summary.waitFor();
      assert.equal(await page.locator("html").getAttribute("dir"), localeMatrix[language][1]);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const items = await summary.locator("li").evaluateAll(rows => rows.map(row => {
        const track = row.querySelector(".country-summary-track");
        const bar = row.querySelector(".country-summary-bar");
        return { country: row.dataset.country, count: row.querySelector("strong").textContent,
          flag: row.querySelector(".country-summary-name [aria-hidden=true]").textContent,
          fill: bar.getBoundingClientRect().width / track.getBoundingClientRect().width,
          motion: window.getComputedStyle(bar).animationName };
      }));
      assert.equal(items.length, expected.size);
      for (const { country, count, flag, fill, motion } of items) {
        assert.equal(count, expected.get(country).toLocaleString(localeMatrix[language][0]));
        assert.equal(flag, String.fromCodePoint(...[...country].map(letter => letter.charCodeAt(0) + 127397)));
        assert(Math.abs(fill - expected.get(country) / peak) < 0.005);
        assert.equal(motion, "none");
      }
      await page.locator(list).waitFor();
      assert((await summary.boundingBox()).y < (await page.locator(list).boundingBox()).y);
      if (capture) {
        await mkdir(compactShots, { recursive: true });
        await summary.screenshot({ path: path.join(compactShots, `${surface}-countries-${language}.png`) });
        await summary.evaluate(element => element.scrollIntoView({ block: "start" }));
        await page.screenshot({ path: path.join(compactShots, `${surface}-list-${language}.png`) });
      }
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await page.locator(".country-summary-bar").first().evaluate(bar =>
      window.getComputedStyle(bar).animationDuration), "0.18s");
  });
}
