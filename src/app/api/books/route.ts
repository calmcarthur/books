import { NextResponse } from "next/server";
import { createBook, listBooks } from "@/lib/db";
import { fetchDescription } from "@/lib/openlibrary.mjs";
import { requireEditPin } from "@/lib/pin-server";
import { parseBookInput, readJsonBody } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ books: await listBooks() });
}

export async function POST(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const input = parseBookInput(parsed.body);
  if (typeof input === "string") {
    return NextResponse.json({ error: input }, { status: 400 });
  }
  if (input.olWorkKey && !input.description) {
    input.description = await fetchDescription(input.olWorkKey).catch(() => null);
  }
  return NextResponse.json({ book: await createBook(input) }, { status: 201 });
}
