import { splitAuthors } from "./constants";
import { alignSeries } from "./openlibrary.mjs";
import type { Book } from "./types";

type Suggestible = { authors: string; genre: string | null; series: string | null };

/**
 * Prefer what the library already says about an author (their usual genre) and its
 * spelling of a series over Open Library's subject guesses.
 */
export function suggestFromLibrary<T extends Suggestible>(item: T, library: Book[]): T {
  const authors = new Set(splitAuthors(item.authors).map((a) => a.toLowerCase()));
  const counts = new Map<string, number>();
  for (const b of library) {
    if (!b.genre || !splitAuthors(b.authors).some((a) => authors.has(a.toLowerCase()))) continue;
    counts.set(b.genre, (counts.get(b.genre) ?? 0) + 1);
  }
  const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const seriesNames = [...new Set(library.map((b) => b.series).filter((s): s is string => Boolean(s)))];
  return { ...item, genre: usual ?? item.genre, series: alignSeries(item.series, seriesNames) };
}
