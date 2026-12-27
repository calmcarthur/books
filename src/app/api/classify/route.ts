import { NextResponse } from "next/server";
import { listBooks } from "@/lib/db";
import { classifyBook, llmProvider } from "@/lib/llm";
import { requireEditPin } from "@/lib/pin-server";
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

  const library = await listBooks();
  const genres = [...new Set(library.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();
  try {
    const book = await classifyBook(title, String(parsed.body.authors ?? "").slice(0, 300), genres);
    return NextResponse.json({ book });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Classification failed." }, { status: 502 });
  }
}
