import { LibraryView } from "@/components/LibraryView";
import { listBooks } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const books = await listBooks();
  return <LibraryView books={books} />;
}
