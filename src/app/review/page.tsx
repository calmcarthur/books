import type { Metadata } from "next";
import { ReviewQueue } from "@/components/ReviewQueue";
import { listBooks } from "@/lib/db";
import type { Book } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Review" };

const desc = (a: number | string | null, b: number | string | null) =>
  a === b ? 0 : a === null ? 1 : b === null ? -1 : a < b ? 1 : -1;

/** Most recently read first; books with an exact finish date before guessed years. */
function byRecency(a: Book, b: Book): number {
  return (
    desc(a.yearRead, b.yearRead) ||
    desc(a.finishedOn, b.finishedOn) ||
    Number(a.yearReadApprox) - Number(b.yearReadApprox) ||
    desc(a.createdAt, b.createdAt)
  );
}

export default async function ReviewPage() {
  const books = await listBooks();
  const queue = books
    .filter((b) => (b.status === "read" || b.status === "dnf") && b.rating === null)
    .sort(byRecency);
  const allTags = [...new Set(books.flatMap((b) => b.tags))].sort();
  return <ReviewQueue books={queue} allTags={allTags} />;
}
