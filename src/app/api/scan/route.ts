import { NextResponse } from "next/server";
import { listBooks } from "@/lib/db";
import { type BookGuess, identifyBooks, llmProvider, parseDataUrl, readBooksFromPhoto } from "@/lib/llm";
import { findBestMatch, normalizeTitle } from "@/lib/openlibrary.mjs";
import { requireEditPin } from "@/lib/pin-server";
import { libraryGenres, suggestFromLibrary } from "@/lib/suggest";
import { splitAuthors } from "@/lib/constants";
import type { Book, ScanCandidate } from "@/lib/types";
import { readJsonBody } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGE_CHARS = 6_000_000;

const surnames = (authors: string) =>
  splitAuthors(authors)
    .map((a) => a.trim().split(/\s+/).pop()?.toLowerCase() ?? "")
    .filter((n) => n.length > 2);

const MAX_TITLES = 40;

const bare = (title: string): BookGuess => ({ title, authors: "", genre: null, series: null, seriesNumber: null, isClassic: false });

/**
 * POST `{ image: dataUrl }` (books read from a photo) or `{ titles: string[] }` (a typed list),
 * each matched against Open Library and the existing library.
 */
export async function POST(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const parsed = await readJsonBody<{ image?: string; titles?: unknown }>(request);
  if (!parsed.ok) return parsed.response;
  const titles = Array.isArray(parsed.body.titles)
    ? parsed.body.titles.map((t) => String(t).trim().slice(0, 200)).filter(Boolean).slice(0, MAX_TITLES)
    : null;

  const library = await listBooks();
  const genres = libraryGenres(library);
  let guesses: BookGuess[];

  if (titles) {
    if (!titles.length) return NextResponse.json({ error: "No titles given." }, { status: 400 });
    guesses = titles.map(bare);
    if (llmProvider()) {
      try {
        const identified = await identifyBooks(titles, genres);
        if (identified.length === titles.length) guesses = identified;
      } catch {
        // Fall back to the raw titles; Open Library still finds most of them.
      }
    }
  } else {
    if (!llmProvider()) {
      return NextResponse.json(
        { error: "Photo scanning needs a GEMINI_API_KEY (free from Google AI Studio) set on the server." },
        { status: 503 },
      );
    }
    const dataUrl = String(parsed.body.image ?? "");
    if (dataUrl.length > MAX_IMAGE_CHARS) {
      return NextResponse.json({ error: "Image is too large." }, { status: 413 });
    }
    const image = parseDataUrl(dataUrl);
    if (!image) return NextResponse.json({ error: "Expected a JPEG, PNG or WebP image." }, { status: 400 });
    try {
      guesses = await readBooksFromPhoto(image, genres);
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not read the photo." },
        { status: 502 },
      );
    }
  }

  const owned = new Map(library.map((b) => [normalizeTitle(b.title), b]));
  const findExisting = (title: string, authors: string): Book | undefined => {
    const t = normalizeTitle(title);
    const exact = owned.get(t);
    if (exact || t.length < 4) return exact;
    const names = surnames(authors);
    return library.find((b) => {
      const lt = normalizeTitle(b.title);
      if (!lt.includes(t) && !t.includes(lt)) return false;
      const startsSame = (lt.startsWith(t) || t.startsWith(lt)) && (t.length < lt.length ? t : lt).split(" ").length >= 3;
      return startsSame || surnames(b.authors).some((n) => names.includes(n));
    });
  };
  const candidates: ScanCandidate[] = [];
  for (let i = 0; i < guesses.length; i += 4) {
    const batch = guesses.slice(i, i + 4);
    const matches = await Promise.all(batch.map((g) => findBestMatch(g.title, g.authors).catch(() => null)));
    batch.forEach((guess, j) => {
      const match = matches[j];
      const existing = findExisting(guess.title, guess.authors) ?? (match ? findExisting(match.title, match.authors) : undefined);
      const merged = suggestFromLibrary(
        {
          ...guess,
          series: match?.series ?? guess.series,
          seriesNumber: match?.seriesNumber ?? guess.seriesNumber,
        },
        library,
      );
      merged.genre ??= match?.genre ?? null;
      candidates.push({ guess: merged, match, existingId: existing?.id ?? null, existingOwnership: existing?.ownership ?? null });
    });
  }
  return NextResponse.json({ candidates });
}
