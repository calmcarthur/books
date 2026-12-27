import { NextResponse } from "next/server";
import { listBooks } from "@/lib/db";
import { classifyBook, llmProvider } from "@/lib/llm";
import { requireEditPin } from "@/lib/pin-server";
import { authorGenres, libraryGenres, suggestFromLibrary } from "@/lib/suggest";
import { readJsonBody } from "@/lib/validate";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** POST `{ title, authors }` → `{ book: { genre, series, seriesNumber, isClassic } }`, or 503 without an LLM key. */
export async function POST(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;
  if (!llmProvider()) return NextResponse.json({ error: "No LLM configured." }, { status: 503 });

  const parsed = await readJsonBody<{ title?: string; authors?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const title = String(parsed.body.title ?? "").trim().slice(0, 300);
  if (!title) return NextResponse.json({ error: "title is required." }, { status: 400 });

  const authors = String(parsed.body.authors ?? "").slice(0, 300);
  const library = await listBooks();
  try {
    const book = await classifyBook(title, authors, libraryGenres(library), authorGenres(authors, library));
    return NextResponse.json({ book: book && suggestFromLibrary(book, library) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Classification failed." }, { status: 502 });
  }
}
