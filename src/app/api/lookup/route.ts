import { NextResponse } from "next/server";
import { searchGoogleBooks } from "@/lib/googlebooks";
import { fetchDescription, searchOpenLibrary } from "@/lib/openlibrary.mjs";
import { listBooks } from "@/lib/db";
import { requireEditPin } from "@/lib/pin-server";
import { llmProvider } from "@/lib/llm";
import { suggestFromLibrary } from "@/lib/suggest";
import type { LookupResult } from "@/lib/types";

export const dynamic = "force-dynamic";

const STUDY_GUIDE = /^(summary|study guide|sparknotes|cliffsnotes|workbook)\b|\b(summary|analysis) of\b/i;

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

  const [ol, google, library] = await Promise.all([
    searchOpenLibrary({ q, limit: 8 }).catch(() => []),
    searchGoogleBooks(q).catch(() => []),
    listBooks(),
  ]);
  const results: LookupResult[] = ol.filter((r) => !STUDY_GUIDE.test(r.title));
  for (const g of google) {
    const dupe = results.some(
      (r) => r.title.toLowerCase() === g.title.toLowerCase() && r.coverId,
    );
    if (!dupe) results.push(g);
  }
  // With an LLM configured the add form asks it for the genre; Open Library's subjects are only a fallback.
  const useLlm = llmProvider() !== null;
  return NextResponse.json({
    results: results
      .slice(0, 12)
      .map((r) => (useLlm ? { ...suggestFromLibrary({ ...r, genre: null }, library), genre: null } : suggestFromLibrary(r, library))),
  });
}
