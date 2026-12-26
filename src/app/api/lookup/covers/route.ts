import { NextResponse } from "next/server";
import { fetchEditionCovers } from "@/lib/openlibrary.mjs";
import { requireEditPin } from "@/lib/pin-server";

export const dynamic = "force-dynamic";

/** GET ?work=OL…W → cover ids from that work's editions. */
export async function GET(request: Request) {
  const denied = requireEditPin(request);
  if (denied) return denied;

  const work = new URL(request.url).searchParams.get("work") ?? "";
  if (!/^OL\d+W$/.test(work)) {
    return NextResponse.json({ error: "Invalid work key." }, { status: 400 });
  }
  const coverIds = await fetchEditionCovers(work).catch(() => []);
  return NextResponse.json({ coverIds });
}
