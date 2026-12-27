import { NextResponse } from "next/server";
import { countBooks } from "@/lib/db";
import { llmProvider } from "@/lib/llm";
import { isEditPinConfigured } from "@/lib/pin-server";

export const dynamic = "force-dynamic";

/** Lightweight readiness check for deploy / uptime monitoring. */
export async function GET() {
  try {
    return NextResponse.json({
      ok: true,
      books: await countBooks(),
      hasTurso: Boolean(process.env.TURSO_DATABASE_URL?.trim().startsWith("libsql:")),
      editPinConfigured: isEditPinConfigured(),
      googleBooksConfigured: Boolean(process.env.GOOGLE_BOOKS_API_KEY),
      photoScanConfigured: llmProvider() !== null,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Health check failed";
    return NextResponse.json({ ok: false, error: message }, { status: 503 });
  }
}
