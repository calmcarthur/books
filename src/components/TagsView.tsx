"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { splitAuthors } from "@/lib/constants";
import type { Book, Tag } from "@/lib/types";
import { BookCover } from "./BookCover";
import { useEditMode } from "./EditMode";

type Shelf = Tag & { books: Book[] };

export function TagsView({ shelves }: { shelves: Shelf[] }) {
  const router = useRouter();
  const { editing } = useEditMode();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState<Set<string>>(() => {
    const names = new Set(searchParams.get("open")?.toLowerCase().split(",") ?? []);
    return new Set(shelves.filter((s) => names.has(s.name.toLowerCase())).map((s) => s.id));
  });

  useEffect(() => {
    const names = shelves.filter((s) => open.has(s.id)).map((s) => s.name);
    const qs = names.length ? `?open=${encodeURIComponent(names.join(","))}` : "";
    window.history.replaceState(null, "", `/tags${qs}`);
  }, [open, shelves]);
  const toggle = (id: string) =>
    setOpen((o) => {
      const next = new Set(o);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function rename(tag: Shelf) {
    const name = prompt("Rename tag", tag.name)?.trim();
    if (!name || name === tag.name) return;
    try {
      await apiFetch("/api/tags", {
        method: "PATCH",
        body: JSON.stringify({ id: tag.id, name }),
      });
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not rename.");
    }
  }

  async function remove(tag: Shelf) {
    if (
      !confirm(
        `Remove the “${tag.name}” tag from ${tag.count} book${tag.count === 1 ? "" : "s"}?`,
      )
    )
      return;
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
      {!shelves.length && (
        <p className="mt-1 text-center text-[var(--ink-muted)] italic">
          No tags yet — add them when editing a book.
        </p>
      )}

      <div className="mx-auto mt-8 max-w-5xl">
        {shelves.map((s) => {
          const isOpen = open.has(s.id);
          return (
            <section key={s.id} className="border-b border-[var(--rule)]/70">
              <button
                type="button"
                onClick={() => toggle(s.id)}
                aria-expanded={isOpen}
                className="flex w-full items-baseline gap-3 py-3 text-left hover:text-[var(--accent)]"
              >
                <h2 className="font-display text-2xl">#{s.name}</h2>
                <span className="leader" />
                <span className="text-sm text-[var(--ink-faint)] tabular-nums">
                  {s.count}
                </span>
                <span
                  className={`text-[var(--ink-faint)] transition-transform ${isOpen ? "rotate-180" : ""}`}
                  aria-hidden
                >
                  ▾
                </span>
              </button>
              {isOpen && editing && (
                <div className="mb-4 flex gap-4 text-sm text-[var(--ink-muted)]">
                  <button
                    type="button"
                    className="link"
                    onClick={() => rename(s)}
                  >
                    rename
                  </button>
                  <button
                    type="button"
                    className="link text-[var(--danger)]"
                    onClick={() => remove(s)}
                  >
                    delete tag
                  </button>
                  <Link
                    href={`/?tag=${encodeURIComponent(s.name)}`}
                    className="link"
                  >
                    open in library
                  </Link>
                </div>
              )}
              {isOpen && (
                <div className="grid grid-cols-3 gap-x-4 gap-y-6 pb-8 sm:grid-cols-5 lg:grid-cols-6">
                  {s.books.map((b) => (
                    <Link key={b.id} href={`/book/${b.id}`} className="group">
                      <BookCover
                        book={b}
                        className="transition-transform group-hover:-translate-y-1"
                      />
                      <p className="font-display mt-2 line-clamp-2 text-[1rem] leading-tight">
                        {b.title}
                      </p>
                      <p className="truncate text-sm text-[var(--ink-muted)] italic">
                        {splitAuthors(b.authors)[0]}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
