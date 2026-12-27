import { splitAuthors } from "./constants";
import { alignSeries } from "./openlibrary.mjs";
import type { Book } from "./types";

type Suggestible = { authors: string; genre: string | null; series: string | null };

/** Genres the library already uses for any of these authors, most common first. */
export function authorGenres(authors: string, library: Book[]): string[] {
  const names = new Set(splitAuthors(authors).map((a) => a.toLowerCase()));
  const counts = new Map<string, number>();
  for (const b of library) {
    if (!b.genre || !splitAuthors(b.authors).some((a) => names.has(a.toLowerCase()))) continue;
    counts.set(b.genre, (counts.get(b.genre) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
}

export function libraryGenres(library: Book[]): string[] {
  return [...new Set(library.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();
}

/** Use the library's spelling of a series, and fall back to the author's usual genre. */
export function suggestFromLibrary<T extends Suggestible>(item: T, library: Book[]): T {
  const seriesNames = [...new Set(library.map((b) => b.series).filter((s): s is string => Boolean(s)))];
  return {
    ...item,
    genre: item.genre ?? authorGenres(item.authors, library)[0] ?? null,
    series: alignSeries(item.series, seriesNames),
  };
}
