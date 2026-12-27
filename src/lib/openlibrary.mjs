/** Open Library helpers shared by the app (src/app/api/lookup) and scripts/enrich.mjs. */

const BASE = "https://openlibrary.org";
const SEARCH_FIELDS =
  "key,title,author_name,cover_i,first_publish_year,edition_count,number_of_pages_median,isbn," +
  "editions,editions.title,editions.cover_i,editions.language,subject,series_name,series_position";

function userAgent() {
  const contact = process.env.OPENLIBRARY_CONTACT?.trim();
  return contact ? `BooksLibrary/1.0 (${contact})` : "BooksLibrary/1.0";
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Patient by default (bulk scripts); `quick` gives up fast for someone waiting on a search box.
 * @param {string | URL} url
 */
async function getJson(url, attempt = 0, quick = false) {
  const res = await fetch(url, {
    headers: { "User-Agent": userAgent(), Accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < (quick ? 1 : 4)) {
    await sleep(quick ? 500 : 2000 * 2 ** attempt);
    return getJson(url, attempt + 1, quick);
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
 *   firstPublished: number | null, description: null, genre: string | null,
 *   series: string | null, seriesNumber: number | null, editionCount?: number }} OlResult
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

/** Works are filed under their original title ("海辺のカフカ"); fall back to the English edition's. */
function pickTitle(doc) {
  const english = doc.editions?.docs?.[0]?.title;
  return english && !/[a-z]/i.test(doc.title ?? "") ? english : doc.title;
}

/** @returns {OlResult} */
function mapDoc(doc) {
  return {
    source: "openlibrary",
    title: pickTitle(doc),
    authors: (doc.author_name ?? []).join(", "),
    coverId: pickCover(doc),
    coverUrl: null,
    olWorkKey: doc.key ? String(doc.key).replace("/works/", "") : null,
    isbn: pickIsbn(doc.isbn),
    pages: doc.number_of_pages_median ?? null,
    firstPublished: doc.first_publish_year ?? null,
    description: null,
    genre: subjectsToGenre(doc.subject),
    ...pickSeries(doc),
    editionCount: doc.edition_count ?? 0,
  };
}

function pickSeries(doc) {
  const fromSubject = (doc.subject ?? []).find((x) => /^series:/i.test(x))?.slice(7).trim();
  const series = doc.series_name?.[0] ?? fromSubject ?? null;
  const n = Number(doc.series_position?.[0]);
  return { series, seriesNumber: series && Number.isFinite(n) && n > 0 ? n : null };
}

/**
 * First matching rule wins; every genre here is one already used in the library.
 * @type {[RegExp, string][]}
 */
const GENRE_RULES = [
  [/young adult|teen/, "Young Adult Fiction"],
  [/juvenile|children'?s (fiction|stories|books)|middle grade/, "Juvenile Fiction"],
  [/science fiction|sci-fi|dystopia|space opera/, "Science Fiction"],
  [/fantasy|magic/, "Fantasy"],
  [/historical fiction|fiction, historical/, "Historical Fiction"],
  [/detective|mystery|crime fiction|fiction, crime/, "Mystery"],
  [/thriller|suspense|espionage/, "Thriller"],
  [/romance|love stories/, "Romance"],
  [/gothic|horror/, "Gothic"],
  [/biography|autobiography|memoir/, "Biography & Autobiography"],
  [/psychology|psychoanalysis/, "Psychology"],
  [/philosophy|ethics|stoic/, "Philosophy"],
  [/self-help|self-actualization|personal development|success|habit/, "Self-help"],
  [/business|economics|management|finance|investing|entrepreneur/, "Business & Economics"],
  [/humor|humour|comedy|satire/, "Comedy"],
  [/adventure stories|adventure fiction/, "Adventure"],
  [/physics|biology|astronomy|chemistry|mathematics|evolution|cosmology/, "Science"],
  [/^fiction|fiction, general|literary fiction|novel/, "Fiction"],
  [/history|non-fiction|nonfiction|science|essays/, "Learning"],
];

/**
 * @param {string[] | undefined} subjects
 * @returns {string | null}
 */
export function subjectsToGenre(subjects) {
  if (!subjects?.length) return null;
  const text = subjects
    .filter((x) => !/^(nyt|series|franchise):/i.test(x))
    .map((x) => x.toLowerCase().replace(/^genre:/, ""));
  for (const [re, genre] of GENRE_RULES) {
    if (text.some((x) => re.test(x))) return genre;
  }
  return null;
}

/**
 * Use the library's spelling of a series when Open Library's is a near match
 * ("Red Rising" → "Red Rising Trilogy").
 * @param {string | null} name
 * @param {string[]} existing
 */
export function alignSeries(name, existing) {
  if (!name) return null;
  const norm = (x) => x.toLowerCase().replace(/\b(the|series|trilogy|saga|duology|chronicles?|books?)\b/g, "").replace(/[^a-z0-9]/g, "");
  const key = norm(name);
  if (key.length < 4) return name;
  return existing.find((e) => norm(e) === key) ?? existing.find((e) => norm(e).startsWith(key) || key.startsWith(norm(e))) ?? name;
}

/**
 * Free-text or title/author search.
 * @param {{ q?: string, title?: string, author?: string, limit?: number, quick?: boolean }} params
 * @returns {Promise<OlResult[]>}
 */
export async function searchOpenLibrary({ q, title, author, limit = 8, quick = false }) {
  const url = new URL(`${BASE}/search.json`);
  if (q) url.searchParams.set("q", q);
  if (title) url.searchParams.set("title", title);
  if (author) url.searchParams.set("author", author);
  url.searchParams.set("fields", SEARCH_FIELDS);
  url.searchParams.set("lang", "en");
  url.searchParams.set("limit", String(limit));
  const data = await getJson(url, 0, quick);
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

/**
 * Best Open Library match for a known title/author, or null if nothing is close.
 * Among near-equal candidates, one with a cover wins.
 * @returns {Promise<OlResult | null>}
 */
export async function findBestMatch(title, authors) {
  const clean = searchableTitle(title);
  const author = String(authors).split(",")[0].trim();
  let results = await searchOpenLibrary({ title: clean, author: author || undefined, limit: 8 }).catch(() => []);
  if (!results.length) {
    results = await searchOpenLibrary({ q: `${clean.split(":")[0]} ${author}`.trim(), limit: 8 }).catch(() => []);
  }
  const scored = results
    .map((r) => ({ r, score: matchScore(r, title, authors) + (r.coverId ? 0.05 : 0) }))
    .sort((a, b) => b.score - a.score);
  return scored[0] && scored[0].score >= 0.5 ? scored[0].r : null;
}
