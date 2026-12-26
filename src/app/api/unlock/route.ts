import { NextResponse } from "next/server";
import { verifyEditPin } from "@/lib/pin-server";
import { readJsonBody } from "@/lib/validate";

export async function POST(request: Request) {
  const parsed = await readJsonBody<{ pin?: string }>(request);
  if (!parsed.ok) return parsed.response;

  if (!verifyEditPin(String(parsed.body.pin ?? ""))) {
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
