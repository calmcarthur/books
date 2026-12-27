"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { splitAuthors } from "@/lib/constants";
import type { Book, Tag } from "@/lib/types";
import { BookCover } from "./BookCover";
import { ChapterHeading } from "./bits";
import { useEditMode } from "./EditMode";

type Shelf = Tag & { books: Book[] };

export function TagsView({ shelves }: { shelves: Shelf[] }) {
  const router = useRouter();
  const { editing } = useEditMode();

  async function rename(tag: Shelf) {
    const name = prompt("Rename tag", tag.name)?.trim();
    if (!name || name === tag.name) return;
    try {
      await apiFetch("/api/tags", { method: "PATCH", body: JSON.stringify({ id: tag.id, name }) });
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not rename.");
    }
  }

  async function remove(tag: Shelf) {
    if (!confirm(`Remove the “${tag.name}” tag from ${tag.count} book${tag.count === 1 ? "" : "s"}?`)) return;
    try {
      await apiFetch(`/api/tags?id=${tag.id}`, { method: "DELETE" });
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not delete.");
    }
  }

  return (
    <div className="rise">
      <h1 className="font-display text-center text-4xl">Tags</h1>
      <p className="mt-1 text-center text-[var(--ink-muted)] italic">
        {shelves.length ? "Little shelves of their own." : "No tags yet — add them when editing a book."}
      </p>

      {shelves.length > 0 && (
        <nav className="mt-6 flex flex-wrap justify-center gap-2">
          {shelves.map((s) => (
            <a key={s.id} href={`#tag-${s.id}`} className="chip hover:border-[var(--accent)]">
              #{s.name} <span className="text-[var(--ink-faint)] tabular-nums">{s.count}</span>
            </a>
          ))}
        </nav>
      )}

      {shelves.map((s) => (
        <section key={s.id} id={`tag-${s.id}`} className="scroll-mt-6">
          <ChapterHeading title={`#${s.name}`} count={s.count} />
          {editing && (
            <div className="-mt-3 mb-4 flex gap-4 text-sm text-[var(--ink-muted)]">
              <button type="button" className="link" onClick={() => rename(s)}>
                rename
              </button>
              <button type="button" className="link text-[var(--danger)]" onClick={() => remove(s)}>
                delete tag
              </button>
              <Link href={`/?tag=${encodeURIComponent(s.name)}`} className="link">
                open in library
              </Link>
            </div>
          )}
          <div className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5 lg:grid-cols-6">
            {s.books.map((b) => (
              <Link key={b.id} href={`/book/${b.id}`} className="group">
                <BookCover book={b} className="transition-transform group-hover:-translate-y-1" />
                <p className="font-display mt-2 line-clamp-2 text-[1rem] leading-tight">{b.title}</p>
                <p className="truncate text-sm text-[var(--ink-muted)] italic">{splitAuthors(b.authors)[0]}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
