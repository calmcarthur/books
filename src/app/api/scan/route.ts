import { NextResponse } from "next/server";
import { listBooks } from "@/lib/db";
import { llmProvider, parseDataUrl, readBooksFromPhoto } from "@/lib/llm";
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

/** POST `{ image: dataUrl }` → books read from the photo, matched against Open Library. */
export async function POST(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;
  if (!llmProvider()) {
    return NextResponse.json(
      { error: "Photo scanning needs a GEMINI_API_KEY (free from Google AI Studio) set on the server." },
      { status: 503 },
    );
  }

  const parsed = await readJsonBody<{ image?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const dataUrl = String(parsed.body.image ?? "");
  if (dataUrl.length > MAX_IMAGE_CHARS) {
    return NextResponse.json({ error: "Image is too large." }, { status: 413 });
  }
  const image = parseDataUrl(dataUrl);
  if (!image) return NextResponse.json({ error: "Expected a JPEG, PNG or WebP image." }, { status: 400 });

  const library = await listBooks();
  const genres = libraryGenres(library);

  let guesses;
  try {
    guesses = await readBooksFromPhoto(image, genres);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not read the photo." },
      { status: 502 },
    );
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
      candidates.push({ guess: merged, match, existingId: existing?.id ?? null });
    });
  }
  return NextResponse.json({ candidates });
}
