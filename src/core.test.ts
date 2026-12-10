import { describe, expect, it, vi, afterEach } from "vitest";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  HISTORY_KEY,
  SEASON,
  loadFeed,
  moveForward,
  newHistory,
  officialUrl,
  parseHistory,
  shuffled,
  validateManifest,
  verifySnapshot,
  type Manifest,
} from "./core";
const manifest = JSON.parse(
  readFileSync("admin/tests/fixtures/preview-manifest.json", "utf8"),
) as Manifest;
const raw = readFileSync(`public${manifest.snapshotUrl}`, "utf8");
afterEach(() => vi.unstubAllGlobals());
describe("candidate snapshot integrity", () => {
  it("accepts the Instagram source domain with integrity checks and rejects private URLs", async () => {
    const data = { schemaVersion: 1, season: SEASON, codes: [{
      code: "NG-dX626jFL", status: "community_submitted_unverified",
      source: "instagram.com", observedAt: "2026-11-18",
    }] };
    async function checked(source: string) {
      const body = JSON.stringify({ ...data, codes: [{ ...data.codes[0], source }] });
      const hash = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body))))
        .map(value => value.toString(16).padStart(2, "0")).join("");
      const candidate = { ...manifest, codeCount: 1, snapshotSha256: hash,
        snapshotUrl: "/data/codes." + hash.slice(0, 16) + ".json" };
      validateManifest(candidate);
      return verifySnapshot(candidate, body);
    }
    expect((await checked("instagram.com"))[0].code).toBe("NG-dX626jFL");
    await expect(checked("https://www.instagram.com/p/DfXT6fmNOND/")).rejects.toThrow();
    await expect(checked("instagram.com.evil.example")).rejects.toThrow();
  });
  it("preserves all exact-case candidates and contains no verified status", async () => {
    const codes = await verifySnapshot(manifest, raw);
    expect(codes).toHaveLength(1132);
    expect(codes[0].code).toBe("NG-dX626jFL");
    expect(
      codes.every((c) => c.status === "community_submitted_unverified"),
    ).toBe(true);
  });
  it("rejects tampering, a different season and unsafe paths", async () => {
    await expect(verifySnapshot(manifest, raw + " ")).rejects.toThrow();
    expect(() =>
      validateManifest({ ...manifest, season: "feb-2026" }),
    ).toThrow();
    expect(() =>
      validateManifest({
        ...manifest,
        snapshotUrl: "https://evil.example/data.json",
      }),
    ).toThrow();
  });
  it("caps manifest counts at 15,000", () => {
    expect(() => validateManifest({ ...manifest, codeCount: 15_000 })).not.toThrow();
    expect(() => validateManifest({ ...manifest, codeCount: 15_001 })).toThrow();
  });
  it("uses an allowlisted official URL and preserves case", () =>
    expect(officialUrl("NG-dX626jFL")).toBe(
      "https://services.nusuk.sa/app?p=27&id=NG-dX626jFL",
    ));
});
describe("local browsing history", () => {
  it("serializes safely, dedupes exact case and scopes season", () => {
    const h = {
      ...newHistory(),
      seen: ["NG-dX626jFL", "NG-dX626jFL", "NG-dx626jFL"],
    };
    expect(parseHistory(JSON.stringify(h)).seen).toHaveLength(2);
    expect(() =>
      parseHistory(JSON.stringify({ ...h, season: "old" })),
    ).toThrow();
    expect(HISTORY_KEY).toContain(SEASON);
  });
  it("rejects untrusted imports", () => {
    expect(() => parseHistory("{")).toThrow();
    expect(() =>
      parseHistory(JSON.stringify({ ...newHistory(), seen: ["<script>"] })),
    ).toThrow();
  });
  it("shuffles every code once, repeatably for a browser seed", () => {
    const items = Array.from({ length: 1132 }, (_, i) => i);
    const a = shuffled(items, 42);
    expect(a).toEqual(shuffled(items, 42));
    expect(a).not.toEqual(shuffled(items, 43));
    expect(new Set(a).size).toBe(1132);
    expect(items[0]).toBe(0);
  });
});
describe("CDN failure and cache fallback", () => {
  it("loads two CDN resources and caches only a checked snapshot", async () => {
    const map = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => map.get(k),
      setItem: (k: string, v: string) => map.set(k, v),
    });
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(manifest)))
      .mockResolvedValueOnce(new Response(raw));
    vi.stubGlobal("fetch", fetcher);
    const feed = await loadFeed();
    expect(feed.cached).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(2);
    fetcher.mockRejectedValue(new Error("offline"));
    const cached = await loadFeed();
    expect(cached.cached).toBe(true);
    expect(cached.manifest.generatedAt).toBe(manifest.generatedAt);
    expect(cached.manifest.season).toBe(manifest.season);
  });
  it("revalidates matching cache bytes, repairs corruption and respects manifest-only changes", async () => {
    let saved = JSON.stringify({manifest,raw});
    const write = vi.fn((_key: string, value: string) => {saved = value;});
    vi.stubGlobal("localStorage",{getItem: () => saved, setItem: write});
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(manifest)));
    vi.stubGlobal("fetch",fetcher);
    expect((await loadFeed()).cached).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(1); expect(write).not.toHaveBeenCalled();
    saved = JSON.stringify({manifest,raw:raw+"x"});
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(manifest))).mockResolvedValueOnce(new Response(raw));
    await loadFeed(); expect(write).toHaveBeenCalledTimes(1);
    const updated={...manifest,maintenance:true};
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(updated))).mockResolvedValueOnce(new Response(raw));
    expect((await loadFeed()).manifest.maintenance).toBe(true);
    expect(JSON.parse(saved).manifest).toEqual(updated);
  });
  it("fails gracefully without a cache and rejects corrupted cached data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    vi.stubGlobal("localStorage", {
      getItem: () => JSON.stringify({ manifest, raw: raw + "bad" }),
    });
    await expect(loadFeed()).rejects.toThrow("تعذر تحميل");
  });
  it("works when storage is blocked", async () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new Error("quota");
      },
    });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(manifest)))
        .mockResolvedValueOnce(new Response(raw)),
    );
    expect((await loadFeed()).codes).toHaveLength(1132);
  });
});

describe("explicit next, skip and tried transitions", () => {
  it("matches the original first-unseen rule after sparse imported history and undo", async () => {
    const order = shuffled(await verifySnapshot(manifest,raw),42);
    const history = {...newHistory(),seen:order.filter((_,i) => i!==987).map(e => e.code)};
    const expected = order.find(e => !history.seen.includes(e.code))!.code;
    for(const action of ["next","skipped","tried"] as const) {
      const first = moveForward(history,history.seen.at(-1),order,action);
      expect(first.current).toBe(expected);
      expect(moveForward(first.history,first.current,order,"next").current).toBeUndefined();
      expect(moveForward(history,history.seen.at(-1),order,action)).toEqual(first);
    }
  });
  it("does not repeat seen codes, records separate annotations, and exhausts", async () => {
    const codes = (await verifySnapshot(manifest, raw)).slice(0, 3);
    let state = {
      history: { ...newHistory(), seen: [codes[0].code] },
      current: codes[0].code as string | undefined,
    };
    state = moveForward(state.history, state.current, codes, "skipped");
    expect(state.current).toBe(codes[1].code);
    expect(state.history.skipped).toEqual([codes[0].code]);
    state = moveForward(state.history, state.current, codes, "tried");
    expect(state.current).toBe(codes[2].code);
    expect(state.history.tried).toEqual([codes[1].code]);
    state = moveForward(state.history, state.current, codes, "next");
    expect(state.current).toBeUndefined();
    expect(state.history.seen).toHaveLength(3);
  });
});

describe("administrative snapshot compatibility", () => {
  it("accepts the currently checked-in feed without fixing its count or order", async () => {
    const live = JSON.parse(
      readFileSync("public/data/manifest.json", "utf8"),
    ) as Manifest;
    expect(
      await verifySnapshot(
        live,
        readFileSync(`public${live.snapshotUrl}`, "utf8"),
      ),
    ).toHaveLength(live.codeCount);
  });
  it("accepts deterministic Python-published records with new observation dates", async () => {
    const folder = mkdtempSync(join(tmpdir(), "nusuk-pipeline-"));
    try {
      const output = join(folder, "stage");
      execFileSync("python3", [
        "-c",
        "from pathlib import Path; import sys; from admin.publishing import stage; from admin.tests.test_pipeline import record; r=record(); r['discoveredAt']='2026-11-04T00:00:00Z'; r['sourceUrl']='https://hisham-nusuk.hisham-nusuk.workers.dev/codes.json'; stage([r],Path(sys.argv[1]))",
        output,
      ]);
      const published = JSON.parse(
        readFileSync(join(output, "manifest.json"), "utf8"),
      ) as Manifest;
      const entries = await verifySnapshot(
        published,
        readFileSync(
          join(output, published.snapshotUrl.split("/").pop()!),
          "utf8",
        ),
      );
      expect(entries[0].source).toBe("hisham-nusuk.hisham-nusuk.workers.dev");
      expect(entries[0].observedAt).toBe("2026-11-04");
      expect(entries[0].status).toBe("community_submitted_unverified");
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
