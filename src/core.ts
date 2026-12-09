import { LocalizedError } from "./i18n";

export const SEASON = "nov-2026";
export const HISTORY_KEY = `nusuk:history:${SEASON}:v1`;
export type Entry = {
  code: string;
  status: "community_submitted_unverified";
  source: string;
  observedAt: string;
};
export type History = {
  version: 1;
  season: string;
  seed: number;
  seen: string[];
  tried: string[];
  skipped: string[];
  current?: string | null;
};
export type Manifest = {
  schemaVersion: number;
  season: string;
  generatedAt: string;
  codeCount: number;
  snapshotUrl: string;
  snapshotSha256: string;
  readOnly: boolean;
  submissionsEnabled: boolean;
  candidatePreview: boolean;
  maintenance: boolean;
};
export type Feed = { manifest: Manifest; codes: Entry[]; cached: boolean };
export const officialUrl = (code: string) =>
  `https://services.nusuk.sa/app?p=27&id=${encodeURIComponent(code)}`;
export const newHistory = (): History => ({
  version: 1,
  season: SEASON,
  seed: crypto.getRandomValues(new Uint32Array(1))[0],
  seen: [],
  tried: [],
  skipped: [],
});
export function parseHistory(raw: string): History {
  const h = JSON.parse(raw);
  if (
    h.version !== 1 ||
    h.season !== SEASON ||
    !Number.isInteger(h.seed) ||
    h.seed < 0 ||
    h.seed > 4294967295 ||
    !["seen", "tried", "skipped"].every(
      (k) =>
        Array.isArray(h[k]) &&
        h[k].length <= 100000 &&
        h[k].every(
          (s: unknown) =>
            typeof s === "string" && /^NG-[A-Za-z0-9]{8}$/.test(s),
        ),
    )
  )
    throw new LocalizedError("invalidHistory");
  const { current, ...history } = h;
  return {
    ...history,
    ...(current === null || (typeof current === "string" && /^NG-[A-Za-z0-9]{8}$/.test(current))
      ? { current } : {}),
    seen: [...new Set<string>(h.seen)],
    tried: [...new Set<string>(h.tried)],
    skipped: [...new Set<string>(h.skipped)],
  };
}
// Optional cursor metadata stays in the existing v1 record for atomic cross-tab updates.
export function restoreCurrent(history: History, order: readonly Entry[]): History {
  const available = new Set(order.map((entry) => entry.code));
  const seen = new Set(history.seen);
  if (history.current && available.has(history.current) && seen.has(history.current))
    return history;

  // Older exports/tabs have no cursor. Recover their last available display without a new view.
  if (history.current !== null) {
    const previous = [...history.seen].reverse().find((code) => available.has(code));
    if (previous) return { ...history, current: previous };
  }
  const next = order.find((entry) => !seen.has(entry.code));
  if (!next && history.current === null) return history;
  return {
    ...history,
    current: next?.code ?? null,
    seen: next ? [...history.seen, next.code] : history.seen,
  };
}

export function readHistory(storage: Pick<Storage, "getItem">): History {
  try {
    return parseHistory(storage.getItem(HISTORY_KEY) || "");
  } catch {
    return newHistory();
  }
}

export function writeHistory(storage: Pick<Storage, "getItem" | "setItem">, history: History) {
  const raw = JSON.stringify(history);
  if (storage.getItem(HISTORY_KEY) !== raw) storage.setItem(HISTORY_KEY, raw);
}

export function shuffled<T>(items: T[], seed: number): T[] {
  const result = [...items];
  let state = seed;
  const random = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function validateManifest(m: Manifest) {
  if (
    m.schemaVersion !== 1 ||
    m.season !== SEASON ||
    !/^\/data\/codes\.[a-f0-9]{16}\.json$/.test(m.snapshotUrl) ||
    !/^[a-f0-9]{64}$/.test(m.snapshotSha256) ||
    !Number.isInteger(m.codeCount) ||
    m.codeCount < 0 ||
    m.codeCount > 15_000 ||
    !Number.isFinite(Date.parse(m.generatedAt)) ||
    typeof m.readOnly !== "boolean" ||
    m.candidatePreview !== true
  )
    throw new LocalizedError("invalidManifest");
}
export async function verifySnapshot(
  manifest: Manifest,
  raw: string,
): Promise<Entry[]> {
  validateManifest(manifest);
  if (raw.length > 4000000) throw new LocalizedError("snapshotTooLarge");
  const hash = [
    ...new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)),
    ),
  ]
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
  if (hash !== manifest.snapshotSha256)
    throw new LocalizedError("checksumError");
  const data = JSON.parse(raw);
  if (
    data.schemaVersion !== 1 ||
    data.season !== SEASON ||
    !Array.isArray(data.codes) ||
    data.codes.length !== manifest.codeCount ||
    new Set(data.codes.map((c: Entry) => c.code)).size !== data.codes.length ||
    !data.codes.every(
      (c: Entry) =>
        /^NG-[A-Za-z0-9]{8}$/.test(c.code) &&
        c.status === "community_submitted_unverified" &&
        [
          "facebook.com",
          "instagram.com",
          "services.nusuk.sa",
          "script.google.com",
          "hisham-nusuk.hisham-nusuk.workers.dev",
        ].includes(c.source) &&
        /^\d{4}-\d{2}-\d{2}$/.test(c.observedAt) &&
        Number.isFinite(Date.parse(`${c.observedAt}T00:00:00Z`)) &&
        new Date(`${c.observedAt}T00:00:00Z`).toISOString().slice(0, 10) ===
          c.observedAt,
    )
  )
    throw new LocalizedError("invalidSnapshot");
  return data.codes;
}
const CACHE_KEY = "nusuk:last-good:v1";
export async function loadFeed(): Promise<Feed> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch("/data/manifest.json", {
      signal: controller.signal,
      cache: "no-cache",
    });
    if (!response.ok) throw new Error("manifest");
    const manifest: Manifest = await response.json();
    validateManifest(manifest);
    // The live manifest is authoritative, including flags outside the snapshot hash.
    // An exact manifest match still requires validation of the locally stored bytes.
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (saved && typeof saved.raw === "string" &&
          JSON.stringify(saved.manifest) === JSON.stringify(manifest)) {
        return { manifest, codes: await verifySnapshot(manifest, saved.raw), cached: false };
      }
    } catch { /* Missing, corrupt or unavailable storage: repair from the CDN. */ }
    const res = await fetch(manifest.snapshotUrl, {
      signal: controller.signal,
    });
    if (!res.ok) throw new Error("snapshot");
    const raw = await res.text();
    const codes = await verifySnapshot(manifest, raw);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ manifest, raw }));
    } catch {
      /* Browsing works without persistent storage. */
    }
    return { manifest, codes, cached: false };
  } catch {
    try {
      const saved = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (saved)
        return {
          manifest: saved.manifest,
          codes: await verifySnapshot(saved.manifest, saved.raw),
          cached: true,
        };
    } catch {
      /* Never use an invalid cached snapshot. */
    }
    throw new LocalizedError("loadError");
  } finally {
    clearTimeout(timeout);
  }
}
export function moveForward(
  history: History,
  current: string | undefined,
  order: Entry[],
  action: "next" | "tried" | "skipped",
) {
  const seen = new Set(history.seen);
  const next = order.find((entry) => !seen.has(entry.code));
  return {
    current: next?.code,
    history: {
      ...history,
      current: next?.code ?? null,
      seen: next ? [...history.seen, next.code] : history.seen,
      ...(action !== "next" && current
        ? { [action]: [...new Set([...history[action], current])] }
        : {}),
    },
  };
}
