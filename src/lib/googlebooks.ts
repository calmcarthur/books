import type { LookupResult } from "./types";
import { subjectsToGenre } from "./openlibrary.mjs";

type Volume = {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publishedDate?: string;
    pageCount?: number;
    categories?: string[];
    description?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

/** Only used when GOOGLE_BOOKS_API_KEY is set — keyless requests are refused by Google. */
export async function searchGoogleBooks(q: string, limit = 6): Promise<LookupResult[]> {
  const key = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  if (!key) return [];
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.searchParams.set("q", q);
  url.searchParams.set("maxResults", String(limit));
  url.searchParams.set("printType", "books");
  url.searchParams.set("key", key);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: Volume[] };
  return (data.items ?? []).flatMap((item) => {
    const v = item.volumeInfo;
    if (!v?.title) return [];
    const thumb = v.imageLinks?.thumbnail ?? v.imageLinks?.smallThumbnail ?? null;
    const year = v.publishedDate ? Number(v.publishedDate.slice(0, 4)) : null;
    const isbn =
      v.industryIdentifiers?.find((i) => i.type === "ISBN_13")?.identifier ??
      v.industryIdentifiers?.find((i) => i.type === "ISBN_10")?.identifier ??
      null;
    return [
      {
        source: "google" as const,
        title: v.title,
        authors: (v.authors ?? []).join(", "),
        coverId: null,
        coverUrl: thumb ? thumb.replace("http://", "https://").replace("&edge=curl", "") : null,
        olWorkKey: null,
        isbn,
        pages: v.pageCount ?? null,
        firstPublished: Number.isFinite(year) ? year : null,
        description: v.description ?? null,
        genre: subjectsToGenre(v.categories),
        series: null,
        seriesNumber: null,
      },
    ];
  });
}
