import type { Ownership, Status } from "./types";

/** The spreadsheet's per-week/month/year averages count from this date. */
export const READING_SINCE = "2003-12-25";

export const STATUS_ORDER: Status[] = ["reading", "want", "read", "dnf", "wont"];

export const STATUS_LABEL: Record<Status, string> = {
  reading: "Reading",
  want: "To read",
  read: "Read",
  dnf: "DNF",
  wont: "Won't read",
};

export const OWNERSHIP_ORDER: Ownership[] = ["owned", "want_to_buy", "not_owned"];

export const OWNERSHIP_LABEL: Record<Ownership, string> = {
  owned: "Owned",
  want_to_buy: "Want to buy",
  not_owned: "Not owned",
};

export function isStatus(v: unknown): v is Status {
  return typeof v === "string" && (STATUS_ORDER as string[]).includes(v);
}

export function isOwnership(v: unknown): v is Ownership {
  return typeof v === "string" && (OWNERSHIP_ORDER as string[]).includes(v);
}

export function coverSrc(
  book: { coverId: number | null; coverUrl: string | null },
  size: "S" | "M" | "L" = "M",
): string | null {
  if (book.coverId) {
    return `https://covers.openlibrary.org/b/id/${book.coverId}-${size}.jpg?default=false`;
  }
  return book.coverUrl;
}

export function splitAuthors(authors: string): string[] {
  return authors
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean);
}

export function authorSlug(name: string): string {
  return encodeURIComponent(name);
}

/** Local calendar date (YYYY-MM-DD) of whoever is running this — the browser when editing. */
export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 4.5 → "4½" */
export function formatRating(r: number): string {
  return Number.isInteger(r) ? String(r) : `${Math.floor(r) || ""}½`;
}

/** Loose key for spotting a title that is already in the library. */
export const titleKey = (t: string): string =>
  t
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]/g, "");
