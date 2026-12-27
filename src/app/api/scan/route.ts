import { NextResponse } from "next/server";
import { listBooks } from "@/lib/db";
import { llmProvider, parseDataUrl, readBooksFromPhoto } from "@/lib/llm";
import { findBestMatch, normalizeTitle } from "@/lib/openlibrary.mjs";
import { requireEditPin } from "@/lib/pin-server";
import { suggestFromLibrary } from "@/lib/suggest";
import type { ScanCandidate } from "@/lib/types";
import { readJsonBody } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_IMAGE_CHARS = 6_000_000;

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
  const genres = [...new Set(library.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();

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
  const candidates: ScanCandidate[] = [];
  for (let i = 0; i < guesses.length; i += 4) {
    const batch = guesses.slice(i, i + 4);
    const matches = await Promise.all(batch.map((g) => findBestMatch(g.title, g.authors).catch(() => null)));
    batch.forEach((guess, j) => {
      const match = matches[j];
      const existing = owned.get(normalizeTitle(guess.title)) ?? (match ? owned.get(normalizeTitle(match.title)) : undefined);
      const merged = suggestFromLibrary(
        {
          ...guess,
          genre: guess.genre ?? match?.genre ?? null,
          series: match?.series ?? guess.series,
          seriesNumber: match?.seriesNumber ?? guess.seriesNumber,
        },
        library,
      );
      candidates.push({ guess: merged, match, existingId: existing?.id ?? null });
    });
  }
  return NextResponse.json({ candidates });
}
