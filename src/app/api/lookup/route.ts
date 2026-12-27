import { NextResponse } from "next/server";
import { searchGoogleBooks } from "@/lib/googlebooks";
import { fetchDescription, searchOpenLibrary } from "@/lib/openlibrary.mjs";
import { listBooks } from "@/lib/db";
import { requireEditPin } from "@/lib/pin-server";
import { identifyBooks, llmProvider } from "@/lib/llm";
import { libraryGenres, suggestFromLibrary } from "@/lib/suggest";
import type { LookupResult } from "@/lib/types";

export const dynamic = "force-dynamic";

const STUDY_GUIDE = /^(summary|sparknotes|cliffsnotes|workbook)\b|\bstudy guide\b|\b(summary|analysis) of\b|\bbook summary\b/i;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Edit distance counting a swapped pair of letters as one edit ("theives" → "thieves"). */
function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

const allowance = (w: string) => (w.length >= 8 ? 2 : w.length >= 4 ? 1 : 0);
const near = (typed: string, word: string) => typed === word || editDistance(typed, word) <= allowance(typed);
const nearPrefix = (typed: string, word: string) =>
  word.startsWith(typed) ||
  (typed.length >= 4 && [-1, 0, 1].some((d) => near(typed, word.slice(0, typed.length + d))));

/**
 * How well a result fits what was typed, or 0 if some word isn't (nearly) there.
 * Exact words beat near-misses, and title words beat author words. The last word may be half-typed,
 * so a prefix counts as fully as a whole word there.
 */
function fit(r: LookupResult, q: string): number {
  const words = fold(q).split(" ");
  const title = fold(r.title).split(" ");
  const author = fold(r.authors).split(" ");
  let total = 0;
  let allInTitle = true;
  for (const [i, w] of words.entries()) {
    const isLast = i === words.length - 1;
    const quality = (hay: string[]) =>
      isLast
        ? hay.some((h) => h.startsWith(w)) ? 3 : hay.some((h) => nearPrefix(w, h)) ? 1 : 0
        : hay.includes(w) ? 3 : hay.some((h) => near(w, h)) ? 1 : 0;
    const inTitle = quality(title);
    const best = Math.max(2 * inTitle, quality(author));
    if (!best) return 0;
    if (!inTitle) allInTitle = false;
    total += best;
  }
  return allInTitle ? total + 4 : total;
}

/**
 * Plain search plus a prefix search (so a half-typed last word like "antim" still finds the book),
 * then results that fit what was typed first, exact titles and well-known books leading.
 */
async function searchTyping(q: string): Promise<{ results: LookupResult[]; fits: number }> {
  const lastWord = fold(q).split(" ").pop() ?? "";
  const prefixSearch: Promise<LookupResult[]> =
    lastWord.length >= 2 ? searchOpenLibrary({ q: `${q}*`, limit: 12, quick: true }).catch(() => []) : Promise.resolve([]);
  const exact = await searchOpenLibrary({ q, limit: 10, quick: true }).catch(() => []);
  // Wildcard searches can be much slower; once the plain one has found something, don't wait long for it.
  const prefix = exact.some((r) => fit(r, q) > 0)
    ? await Promise.race([prefixSearch, new Promise<LookupResult[]>((done) => setTimeout(() => done([]), 1500))])
    : await prefixSearch;
  const seen = new Set<string | null>();
  const all = [...exact, ...prefix].filter((r) => !seen.has(r.olWorkKey) && seen.add(r.olWorkKey));
  const score = (r: LookupResult) =>
    (fold(r.title) === fold(q) ? 1000 : 0) + 50 * fit(r, q) + Math.log2(1 + (r.editionCount ?? 0));
  const fitting = all.filter((r) => fit(r, q) > 0).sort((a, b) => score(b) - score(a));
  const rest = exact.filter((r) => !fitting.includes(r));
  return { results: [...fitting, ...rest], fits: fitting.length };
}

/**
 * GET ?q=free text  → candidates for the add form.
 * GET ?work=OL…W    → description for a chosen Open Library work.
 */
export async function GET(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const work = params.get("work");
  if (work) {
    if (!/^OL\d+W$/.test(work)) {
      return NextResponse.json({ error: "Invalid work key." }, { status: 400 });
    }
    const description = await fetchDescription(work).catch(() => null);
    return NextResponse.json({ description });
  }

  const q = params.get("q")?.trim();
  if (!q || q.length < 2) return NextResponse.json({ results: [] });

  const [typed, google, library] = await Promise.all([
    searchTyping(q),
    searchGoogleBooks(q).catch(() => []),
    listBooks(),
  ]);
  let ol = typed.results;
  let didYouMean: string | null = null;
  // Nothing resembling the query usually means a misspelling Open Library can't see past ("lonsome dove") — ask the LLM what was meant.
  if (!typed.fits && !google.length && q.length >= 4 && llmProvider()) {
    const [guess] = await identifyBooks([q], libraryGenres(library)).catch(() => []);
    if (guess && fold(guess.title) !== fold(q)) {
      let found = await searchOpenLibrary({ q: `${guess.title} ${guess.authors}`.trim(), limit: 8, quick: true }).catch(() => []);
      if (!found.length) found = await searchOpenLibrary({ q: guess.title, limit: 8, quick: true }).catch(() => []);
      if (found.length) {
        ol = found;
        didYouMean = guess.authors ? `${guess.title} by ${guess.authors}` : guess.title;
      }
    }
  }
  const results: LookupResult[] = ol.filter((r) => !STUDY_GUIDE.test(`${r.title} | ${r.authors}`));
  for (const g of google) {
    const dupe = results.some(
      (r) => r.title.toLowerCase() === g.title.toLowerCase() && r.coverId,
    );
    if (!dupe) results.push(g);
  }
  // With an LLM configured the add form asks it for the genre; Open Library's subjects are only a fallback.
  const useLlm = llmProvider() !== null;
  return NextResponse.json({
    didYouMean,
    results: results
      .slice(0, 12)
      .map((r) => (useLlm ? { ...suggestFromLibrary({ ...r, genre: null }, library), genre: null } : suggestFromLibrary(r, library))),
  });
}
