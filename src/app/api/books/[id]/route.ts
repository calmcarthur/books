import { NextResponse } from "next/server";
import { deleteBook, getBook, updateBook } from "@/lib/db";
import { requireEditPin } from "@/lib/pin-server";
import { parseBookInput, readJsonBody, toInput } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/api/books/[id]">) {
  const { id } = await ctx.params;
  const book = await getBook(id);
  if (!book) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json({ book });
}

/** Accepts partial bodies (e.g. just `{ status }`) — merged over the stored book. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/books/[id]">) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  const existing = await getBook(id);
  if (!existing) return NextResponse.json({ error: "Not found." }, { status: 404 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const input = parseBookInput(parsed.body, toInput(existing));
  if (typeof input === "string") {
    return NextResponse.json({ error: input }, { status: 400 });
  }
  return NextResponse.json({ book: await updateBook(id, input) });
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/books/[id]">) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const { id } = await ctx.params;
  if (!(await deleteBook(id))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
