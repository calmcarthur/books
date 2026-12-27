import type { Metadata } from "next";
import { TagsView } from "@/components/TagsView";
import { listBooks, listTags } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Tags" };

export default async function TagsPage() {
  const [tags, books] = await Promise.all([listTags(), listBooks()]);
  const shelves = tags.map((t) => ({
    ...t,
    books: books.filter((b) => b.tags.some((name) => name.toLowerCase() === t.name.toLowerCase())),
  }));
  return <TagsView shelves={shelves} />;
}
