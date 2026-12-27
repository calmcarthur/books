import { isOwnership, isStatus } from "./constants";
import type { BookDetail, BookInput } from "./types";

export async function readJsonBody<T = Record<string, unknown>>(
  request: Request,
): Promise<{ ok: true; body: T } | { ok: false; response: Response }> {
  try {
    const body = (await request.json()) as T;
    return { ok: true, body };
  } catch {
    return {
      ok: false,
      response: Response.json({ error: "Invalid JSON body." }, { status: 400 }),
    };
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(v: unknown, max = 500): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

function int(v: unknown, min: number, max: number): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function toInput(book: BookDetail): BookInput {
  const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = book;
  return rest;
}

/**
 * Merge a (possibly partial) body over an existing book and validate the result.
 * Returns an error message string when invalid.
 */
function halfStars(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(5, Math.max(0.5, Math.round(n * 2) / 2));
}

export function parseBookInput(
  body: Record<string, unknown>,
  base?: BookInput,
): BookInput | string {
  const pick = <K extends keyof BookInput>(key: K): unknown =>
    key in body ? body[key] : base?.[key];

  const title = text(pick("title"));
  const authors = text(pick("authors"));
  if (!title) return "Title is required.";
  if (!authors) return "Author is required.";

  const status = pick("status");
  const ownership = pick("ownership");
  if (!isStatus(status)) return "Invalid status.";
  if (!isOwnership(ownership)) return "Invalid ownership.";

  const finishedOn = text(pick("finishedOn"), 10);
  if (finishedOn && !ISO_DATE.test(finishedOn)) return "Finished date must be YYYY-MM-DD.";

  let yearRead = int(pick("yearRead"), 1900, 2100);
  let yearReadApprox = Boolean(pick("yearReadApprox"));
  if (finishedOn && yearRead == null) {
    yearRead = Number(finishedOn.slice(0, 4));
    yearReadApprox = false;
  }
  if (yearRead == null) yearReadApprox = false;

  const seriesRaw = pick("seriesNumber");
  const seriesNumber =
    seriesRaw == null || seriesRaw === "" || !Number.isFinite(Number(seriesRaw))
      ? null
      : Number(seriesRaw);

  const rawTags = pick("tags");
  const tags = Array.isArray(rawTags)
    ? [...new Set(rawTags.map((t) => text(t, 40)).filter((t): t is string => Boolean(t)))]
    : [];

  return {
    title,
    authors,
    status,
    ownership,
    isClassic: Boolean(pick("isClassic")),
    genre: text(pick("genre"), 80),
    series: text(pick("series"), 200),
    seriesNumber,
    yearRead,
    yearReadApprox,
    finishedOn,
    rating: halfStars(pick("rating")),
    notes: text(pick("notes"), 10000),
    coverId: int(pick("coverId"), 1, Number.MAX_SAFE_INTEGER),
    coverUrl: text(pick("coverUrl"), 1000),
    olWorkKey: text(pick("olWorkKey"), 80),
    isbn: text(pick("isbn"), 20),
    pages: int(pick("pages"), 1, 100000),
    firstPublished: int(pick("firstPublished"), -3000, 2100),
    copies: int(pick("copies"), 1, 99) ?? 1,
    description: text(pick("description"), 20000),
    tags,
  };
}
