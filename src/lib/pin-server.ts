import { timingSafeEqual } from "crypto";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function safeEqual(submitted: string | null | undefined, expected: string): boolean {
  const a = Buffer.from(submitted ?? "");
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function isEditPinConfigured(): boolean {
  return Boolean(process.env.BOOKS_EDIT_PIN);
}

/** Edit password — add, edit, and remove books and tags. */
export function verifyEditPin(submitted: string | null | undefined): boolean {
  const expected = process.env.BOOKS_EDIT_PIN;
  if (!expected) {
    if (isProduction()) {
      console.error("[books] BOOKS_EDIT_PIN is not set — editing is disabled in production.");
      return false;
    }
    return submitted === "books";
  }
  return safeEqual(submitted, expected);
}

export function requireEditPin(request: Request): Response | null {
  const pin = request.headers.get("x-edit-pin");
  if (!verifyEditPin(pin)) {
    return Response.json(
      { error: "Invalid password. Unlock editing to make changes." },
      { status: 401 },
    );
  }
  return null;
}
