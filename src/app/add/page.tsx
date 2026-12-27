import type { Metadata } from "next";
import { AddView } from "@/components/AddView";
import { listBooks } from "@/lib/db";
import { llmProvider } from "@/lib/llm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Add books" };

export default async function AddPage() {
  const books = await listBooks();
  const genres = [...new Set(books.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();
  const allTags = [...new Set(books.flatMap((b) => b.tags))].sort();
  return (
    <AddView
      genres={genres}
      allTags={allTags}
      library={books.map((b) => ({ id: b.id, title: b.title }))}
      photoEnabled={llmProvider() !== null}
    />
  );
}
