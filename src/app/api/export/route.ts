import { listBooks } from "@/lib/db";
import { OWNERSHIP_LABEL, STATUS_LABEL } from "@/lib/constants";

export const dynamic = "force-dynamic";

function cell(v: unknown): string {
  if (v == null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Full library as CSV (UTF-8 with BOM so Excel opens it cleanly). */
export async function GET() {
  const books = await listBooks();
  const header = [
    "Title",
    "Authors",
    "Status",
    "Ownership",
    "Copies",
    "Classic",
    "Series",
    "#",
    "Year Read",
    "Finished On",
    "Genre",
    "Tags",
    "Rating",
    "Notes",
    "ISBN",
    "Pages",
    "First Published",
  ];
  const rows = books.map((b) => [
    b.title,
    b.authors,
    STATUS_LABEL[b.status],
    OWNERSHIP_LABEL[b.ownership],
    b.copies,
    b.isClassic ? "Yes" : "",
    b.series,
    b.seriesNumber,
    b.yearRead ? (b.yearReadApprox ? `<= ${b.yearRead}` : b.yearRead) : "",
    b.finishedOn,
    b.genre,
    b.tags.join("; "),
    b.rating,
    b.notes,
    b.isbn,
    b.pages,
    b.firstPublished,
  ]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new Response("\uFEFF" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="library-${date}.csv"`,
    },
  });
}
