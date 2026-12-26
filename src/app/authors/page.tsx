import type { Metadata } from "next";
import { AuthorIndex, type AuthorEntry } from "@/components/AuthorIndex";
import { splitAuthors } from "@/lib/constants";
import { listBooks } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Authors" };

export default async function AuthorsPage() {
  const books = await listBooks();
  const map = new Map<string, AuthorEntry>();
  for (const b of books) {
    for (const name of splitAuthors(b.authors)) {
      const e = map.get(name) ?? { name, total: 0, read: 0, reading: 0 };
      e.total++;
      if (b.status === "read") e.read++;
      if (b.status === "reading") e.reading++;
      map.set(name, e);
    }
  }
  return <AuthorIndex authors={[...map.values()]} />;
}
