/** Open Library helpers shared by the app (src/app/api/lookup) and scripts/enrich.mjs. */

const BASE = "https://openlibrary.org";
const SEARCH_FIELDS =
  "key,title,author_name,cover_i,first_publish_year,number_of_pages_median,isbn," +
  "editions,editions.cover_i,editions.language";

function userAgent() {
  const contact = process.env.OPENLIBRARY_CONTACT?.trim();
  return contact ? `BooksLibrary/1.0 (${contact})` : "BooksLibrary/1.0";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, attempt = 0) {
  const res = await fetch(url, {
    headers: { "User-Agent": userAgent(), Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    await sleep(2000 * 2 ** attempt);
    return getJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`Open Library ${res.status} for ${url}`);
  return res.json();
}

/** @param {string[] | undefined} isbns */
function pickIsbn(isbns) {
  if (!isbns?.length) return null;
  return isbns.find((i) => i.length === 13 && i.startsWith("978")) ?? isbns[0];
}

/**
 * @typedef {{ source: "openlibrary", title: string, authors: string, coverId: number | null,
 *   coverUrl: null, olWorkKey: string | null, isbn: string | null, pages: number | null,
 *   firstPublished: number | null, description: null }} OlResult
 */

/**
 * The work-level cover is sometimes a foreign or unrelated edition; the best-matching
 * English edition's cover is usually the one people recognise.
 */
function pickCover(doc) {
  const edition = doc.editions?.docs?.[0];
  if (edition?.cover_i > 0 && (!edition.language || edition.language.includes("eng"))) {
    return edition.cover_i;
  }
  return doc.cover_i ?? null;
}

/** @returns {OlResult} */
function mapDoc(doc) {
  return {
    source: "openlibrary",
    title: doc.title,
    authors: (doc.author_name ?? []).join(", "),
    coverId: pickCover(doc),
    coverUrl: null,
    olWorkKey: doc.key ? String(doc.key).replace("/works/", "") : null,
    isbn: pickIsbn(doc.isbn),
    pages: doc.number_of_pages_median ?? null,
    firstPublished: doc.first_publish_year ?? null,
    description: null,
  };
}

/**
 * Free-text or title/author search.
 * @param {{ q?: string, title?: string, author?: string, limit?: number }} params
 * @returns {Promise<OlResult[]>}
 */
export async function searchOpenLibrary({ q, title, author, limit = 8 }) {
  const url = new URL(`${BASE}/search.json`);
  if (q) url.searchParams.set("q", q);
  if (title) url.searchParams.set("title", title);
  if (author) url.searchParams.set("author", author);
  url.searchParams.set("fields", SEARCH_FIELDS);
  url.searchParams.set("lang", "en");
  url.searchParams.set("limit", String(limit));
  const data = await getJson(url);
  return (data.docs ?? []).map(mapDoc);
}

/**
 * Work description, cleaned of Open Library's markdown link footers.
 * @param {string} workKey e.g. "OL17363125W"
 * @returns {Promise<string | null>}
 */
export async function fetchDescription(workKey) {
  const data = await getJson(`${BASE}/works/${workKey}.json`);
  const raw = typeof data.description === "string" ? data.description : data.description?.value;
  if (!raw) return null;
  return raw
    .split(/\n-{3,}\n|\n\[source\]|\(\[source\]/i)[0]
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*{1,3}([^*\n]+)\*{1,3}/g, "$1")
    .replace(/\r/g, "")
    .trim();
}

/**
 * Cover ids from a work's editions, for choosing a different cover.
 * @param {string} workKey
 * @returns {Promise<number[]>}
 */
export async function fetchEditionCovers(workKey) {
  const data = await getJson(`${BASE}/works/${workKey}/editions.json?limit=60`);
  const ids = new Set();
  for (const e of data.entries ?? []) {
    for (const c of e.covers ?? []) if (c > 0) ids.add(c);
  }
  return [...ids].slice(0, 30);
}

/** Drop notes like "(old)", "(Paper copy)", "Collectors Edition" before searching. */
export function searchableTitle(s) {
  return String(s)
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+collector'?s edition$/i, "")
    .trim();
}

export function normalizeTitle(s) {
  return searchableTitle(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "and")
    .replace(/'/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .split(":")[0]
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function lastName(author) {
  const parts = String(author).trim().split(/\s+/);
  return (parts[parts.length - 1] ?? "").toLowerCase().replace(/[^a-z]/g, "");
}

/**
 * Score how well a search result matches our title/author (0..1).
 * @param {OlResult} result
 * @param {string} title
 * @param {string} authors
 */
export function matchScore(result, title, authors) {
  const want = normalizeTitle(title);
  const got = normalizeTitle(result.title);
  let t = 0;
  if (want === got) t = 1;
  else if (got.startsWith(want) || want.startsWith(got)) t = 0.8;
  else if (got.includes(want) || want.includes(got)) t = 0.6;
  else {
    const a = new Set(want.split(" "));
    const b = new Set(got.split(" "));
    const overlap = [...a].filter((w) => b.has(w)).length;
    t = (overlap / Math.max(a.size, b.size)) * 0.6;
  }
  if (want !== got && (got.length > want.length * 2.5 || /\b(set|box|collection|books \d)\b/.test(got))) {
    t *= 0.6;
  }
  const firstAuthor = lastName(String(authors).split(",")[0]);
  const a = firstAuthor && result.authors.toLowerCase().includes(firstAuthor) ? 1 : 0;
  return t * 0.7 + a * 0.3 + (result.coverId ? 0.02 : 0);
}
