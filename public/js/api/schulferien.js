// The one place that talks to schulferien-api.de: official Ferien names and
// ranges, which beste.schule lacks. It asks per calendar year: v2/next leaves
// out the Ferien that are running. It's a community project, so nothing here
// throws: every failure resolves to [] and the caller uses its heuristic.

import { cached } from "../data/cache.js";
import { isoDate } from "../data/repository.js";

const BASE_URL = "https://schulferien-api.de/api/v2";
const REQUEST_TIMEOUT_MS = 8_000;
// The calendar hardly changes.
const STALE_MS = 12 * 60 * 60_000;

/** beste.schule's /api/school returns the full German name; this API takes codes. */
const STATE_CODES = {
  "Baden-Württemberg": "BW",
  Bayern: "BY",
  Berlin: "BE",
  Brandenburg: "BB",
  Bremen: "HB",
  Hamburg: "HH",
  Hessen: "HE",
  "Mecklenburg-Vorpommern": "MV",
  Niedersachsen: "NI",
  "Nordrhein-Westfalen": "NW",
  "Rheinland-Pfalz": "RP",
  Saarland: "SL",
  Sachsen: "SN",
  "Sachsen-Anhalt": "ST",
  "Schleswig-Holstein": "SH",
  Thüringen: "TH",
};

export function stateCodeFor(stateName) {
  return STATE_CODES[String(stateName ?? "").trim()] ?? null;
}

/**
 * Dates arrive as "2027-08-20T23:59Z" (inclusive end). Sliced, not parsed:
 * `new Date()` would roll it into the 21st in Europe/Berlin.
 */
function toIsoDate(value) {
  return String(value ?? "").slice(0, 10);
}

/** Cut after the coming Sommerferien: the rest is the following school year. */
function untilSummerInclusive(entries) {
  const today = isoDate(new Date());
  const index = entries.findIndex((entry) => entry.name === "Sommerferien" && entry.to >= today);
  return index === -1 ? entries : entries.slice(0, index + 1);
}

function normalize(raw) {
  return {
    name: raw?.name_cp ?? raw?.name ?? "",
    from: toIsoDate(raw?.start),
    to: toIsoDate(raw?.end),
  };
}

async function fetchYear(code, year) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}/${year}?states=${encodeURIComponent(code)}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`schulferien-api.de: HTTP ${res.status}`);
    const body = await res.json();
    const rows = Array.isArray(body) ? body : (body?.holidays ?? body?.data);
    if (!Array.isArray(rows)) throw new Error("schulferien-api.de: unexpected body");
    return rows;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Official school holidays of the current school year, running ones included.
 * @param {string} stateName e.g. "Sachsen", straight from /api/school
 * @returns {Promise<{name: string, from: string, to: string}[]>} [] on any failure
 */
export async function fetchSchulferien(stateName) {
  const code = stateCodeFor(stateName);
  if (!code) return [];

  try {
    // Throw inside the fetcher so cached() doesn't keep the failure.
    return await cached(
      `schulferien:${code}`,
      async () => {
        // The two calendar years the current school year touches.
        const now = new Date();
        const first = now.getMonth() < 6 ? now.getFullYear() - 1 : now.getFullYear();
        const results = await Promise.allSettled([first, first + 1].map((year) => fetchYear(code, year)));
        // One missing year costs its names, not the other's.
        const loaded = results.filter((r) => r.status === "fulfilled");
        if (!loaded.length) throw results[0].reason;

        const entries = loaded
          .flatMap((r) => r.value)
          .map(normalize)
          .filter((entry) => entry.name && entry.from && entry.to)
          .sort((a, b) => a.from.localeCompare(b.from));
        const unique = [...new Map(entries.map((e) => [`${e.name}|${e.from}`, e])).values()];
        return untilSummerInclusive(unique);
      },
      { staleMs: STALE_MS }
    );
  } catch {
    // Any failure: no official names this time.
    return [];
  }
}
