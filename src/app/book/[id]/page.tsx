import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookDetailView } from "@/components/BookDetailView";
import { splitAuthors } from "@/lib/constants";
import { getBook, listBooks } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/book/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const book = await getBook(id);
  return { title: book ? book.title : "Not found" };
}

export default async function BookPage(props: PageProps<"/book/[id]">) {
  const { id } = await props.params;
  const [book, all] = await Promise.all([getBook(id), listBooks()]);
  if (!book) notFound();

  const authors = splitAuthors(book.authors);
  const related = all
    .filter((b) => b.id !== book.id && splitAuthors(b.authors).some((a) => authors.includes(a)))
    .sort(
      (a, b) =>
        (a.series ?? "").localeCompare(b.series ?? "") ||
        (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0) ||
        a.title.localeCompare(b.title),
    )
    .slice(0, 12);
  const genres = [...new Set(all.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();
  const allTags = [...new Set(all.flatMap((b) => b.tags))].sort();

  return <BookDetailView book={book} related={related} genres={genres} allTags={allTags} />;
}
