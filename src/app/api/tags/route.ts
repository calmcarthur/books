import { NextResponse } from "next/server";
import { deleteTag, listTags, renameTag } from "@/lib/db";
import { requireEditPin } from "@/lib/pin-server";
import { readJsonBody } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ tags: await listTags() });
}

/** Rename a tag: `{ id, name }`. Tags are created implicitly when saved on a book. */
export async function PATCH(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const parsed = await readJsonBody<{ id?: string; name?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const name = String(parsed.body.name ?? "").trim().slice(0, 40);
  if (!parsed.body.id || !name) {
    return NextResponse.json({ error: "id and name are required." }, { status: 400 });
  }
  try {
    if (!(await renameTag(parsed.body.id, name))) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
  } catch {
    return NextResponse.json({ error: "A tag with that name already exists." }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const id = new URL(request.url).searchParams.get("id");
  if (!id || !(await deleteTag(id))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
