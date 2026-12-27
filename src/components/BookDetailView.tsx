"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { OWNERSHIP_LABEL, authorSlug, splitAuthors } from "@/lib/constants";
import type { Book, BookDetail } from "@/lib/types";
import { BookCover } from "./BookCover";
import { BookForm } from "./BookForm";
import { CoverPicker } from "./CoverPicker";
import { Stars, StatusMark, yearLabel } from "./bits";
import { useEditMode } from "./EditMode";

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

type Props = { book: BookDetail; related: Book[]; genres: string[]; allTags: string[] };

export function BookDetailView({ book, related, genres, allTags }: Props) {
  const router = useRouter();
  const { editing } = useEditMode();
  const [editingForm, setEditingForm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pickingCover, setPickingCover] = useState(false);
  const [rating, setRating] = useState(book.rating);

  async function save(patch: Partial<BookDetail>, optimistic?: () => void) {
    optimistic?.();
    try {
      await apiFetch(`/api/books/${book.id}`, { method: "PATCH", body: JSON.stringify(patch) });
      router.refresh();
    } catch (err) {
      setRating(book.rating);
      alert(err instanceof Error ? err.message : "Could not save.");
    }
  }

  async function handleDelete() {
    if (!confirm(`Remove “${book.title}” from the library?`)) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/books/${book.id}`, { method: "DELETE" });
      router.push("/");
      router.refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not delete.");
      setDeleting(false);
    }
  }

  const authors = splitAuthors(book.authors);
  const facts: [string, React.ReactNode][] = [];
  facts.push(["Status", <StatusMark key="s" status={book.status} />]);
  facts.push([
    "Shelf",
    book.ownership === "owned" && book.copies > 1 ? `${OWNERSHIP_LABEL.owned} · ${book.copies} copies` : OWNERSHIP_LABEL[book.ownership],
  ]);
  if (book.genre)
    facts.push([
      "Genre",
      <Link key="g" href={`/?genre=${encodeURIComponent(book.genre)}`} className="link">
        {book.genre}
      </Link>,
    ]);
  if (book.finishedOn) facts.push(["Finished", formatDate(book.finishedOn)]);
  else if (book.yearRead) facts.push(["Read", book.yearReadApprox ? `${book.yearRead} or earlier` : yearLabel(book)]);
  if (book.pages) facts.push(["Pages", book.pages]);
  if (book.firstPublished) facts.push(["First published", book.firstPublished]);
  if (book.isbn) facts.push(["ISBN", <span key="i" className="tabular-nums">{book.isbn}</span>]);
  if (book.isClassic) facts.push(["Classic", "Yes"]);

  return (
    <article className="rise">
      <Link href="/" className="smallcaps text-sm text-[var(--ink-muted)] hover:text-[var(--ink)]">
        ← Library
      </Link>

      <div className="mt-6 grid gap-8 sm:grid-cols-[minmax(0,260px)_1fr] sm:gap-12">
        <div className="mx-auto w-44 sm:w-full">
          <BookCover book={book} size="L" />
          {editing && (
            <button
              type="button"
              onClick={() => setPickingCover(true)}
              className="link mt-3 block w-full text-center text-sm text-[var(--ink-muted)]"
            >
              {book.coverId || book.coverUrl ? "Change cover" : "Add a cover"}
            </button>
          )}
        </div>

        <div className="min-w-0">
          {book.series && (
            <p className="smallcaps text-sm text-[var(--accent)]">
              <Link href={`/?q=${encodeURIComponent(book.series)}`} className="hover:underline">
                {book.series}
              </Link>
              {book.seriesNumber != null && <> · Book {book.seriesNumber}</>}
            </p>
          )}
          <h1 className="font-display mt-1 text-4xl sm:text-5xl">{book.title}</h1>
          <p className="mt-2 text-xl text-[var(--ink-muted)] italic">
            by{" "}
            {authors.map((a, i) => (
              <span key={a}>
                {i > 0 && (i === authors.length - 1 ? " & " : ", ")}
                <Link href={`/authors/${authorSlug(a)}`} className="link">
                  {a}
                </Link>
              </span>
            ))}
          </p>
          {editing ? (
            <div className="mt-3">
              <Stars value={rating} onChange={(v) => save({ rating: v }, () => setRating(v))} />
            </div>
          ) : (
            book.rating && (
              <div className="mt-3">
                <Stars value={book.rating} size="text-xl" />
              </div>
            )
          )}

          <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-y border-[var(--rule)] py-4">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="smallcaps text-[var(--ink-faint)]">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>

          {book.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {book.tags.map((t) => (
                <Link key={t} href={`/?tag=${encodeURIComponent(t)}`} className="chip hover:border-[var(--accent)]">
                  #{t}
                </Link>
              ))}
            </div>
          )}

          {book.notes && (
            <section className="mt-6">
              <h2 className="smallcaps text-sm text-[var(--ink-faint)]">Notes</h2>
              <p className="mt-1 border-l-2 border-[var(--accent)]/40 pl-4 text-lg whitespace-pre-line italic">
                {book.notes}
              </p>
            </section>
          )}

          {book.description && (
            <section className="mt-6">
              <h2 className="smallcaps text-sm text-[var(--ink-faint)]">About the book</h2>
              <p className="mt-1 leading-relaxed whitespace-pre-line text-[var(--ink)]/90 first-letter:float-left first-letter:mr-1.5 first-letter:font-[family-name:var(--font-display)] first-letter:text-5xl first-letter:leading-[0.85] first-letter:text-[var(--accent)]">
                {book.description}
              </p>
            </section>
          )}

          {editing && (
            <div className="mt-8 flex gap-2">
              <button type="button" onClick={() => setEditingForm(true)} className="btn btn-primary">
                Edit
              </button>
              <button type="button" onClick={handleDelete} disabled={deleting} className="btn btn-danger">
                {deleting ? "Removing…" : "Remove"}
              </button>
            </div>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-14">
          <div className="fleuron smallcaps mb-6 text-sm">Also on the shelf by {authors[0]}</div>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-6">
            {related.map((b) => (
              <Link key={b.id} href={`/book/${b.id}`} className="group">
                <BookCover book={b} className="transition-transform group-hover:-translate-y-1" />
                <p className="font-display mt-1.5 line-clamp-2 text-[0.95rem] leading-tight">{b.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {pickingCover && (
        <CoverPicker
          title={book.title}
          authors={book.authors}
          workKey={book.olWorkKey}
          onClose={() => setPickingCover(false)}
          onPick={(choice) => {
            setPickingCover(false);
            void save(choice);
          }}
        />
      )}

      {editingForm && (
        <BookForm
          book={book}
          genres={genres}
          allTags={allTags}
          onClose={() => setEditingForm(false)}
          onSaved={() => {
            setEditingForm(false);
            router.refresh();
          }}
        />
      )}
    </article>
  );
}
