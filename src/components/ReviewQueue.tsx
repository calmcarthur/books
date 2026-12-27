"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import type { Book } from "@/lib/types";
import { BookCover } from "./BookCover";
import { TagInput } from "./BookForm";
import { useEditMode } from "./EditMode";
import { Stars } from "./Stars";

const SKIPPED_KEY = "books_review_skipped";

type Draft = { rating: number | null; notes: string; tags: string[] };
type SaveState = "saving" | "saved" | "error";

function readSkipped(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SKIPPED_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

function writeSkipped(ids: Set<string>) {
  localStorage.setItem(SKIPPED_KEY, JSON.stringify([...ids]));
}

export function ReviewQueue({ books, allTags }: { books: Book[]; allTags: string[] }) {
  const { editing, openUnlock } = useEditMode();

  if (!editing) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-display text-3xl">Rate &amp; review</h1>
        <p className="mt-2 text-[var(--ink-muted)]">Unlock editing to work through your unrated books.</p>
        <button type="button" onClick={openUnlock} className="btn btn-primary mt-6">
          Unlock editing
        </button>
      </div>
    );
  }
  return <Queue books={books} allTags={allTags} />;
}

const fromBook = (b: Book): Draft => ({ rating: b.rating, notes: b.notes ?? "", tags: b.tags });

function Queue({ books, allTags }: { books: Book[]; allTags: string[] }) {
  // Mounted only once edit mode is known on the client, so localStorage is safe here.
  const [order] = useState(() => {
    const skipped = readSkipped();
    return [...books.filter((b) => !skipped.has(b.id)), ...books.filter((b) => skipped.has(b.id))];
  });
  const [pos, setPos] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saves, setSaves] = useState<Record<string, SaveState>>({});
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const tagsRef = useRef<HTMLInputElement>(null);
  const nextRef = useRef(() => {});

  const book = order[pos] as Book | undefined;
  const draft: Draft = book ? (drafts[book.id] ?? fromBook(book)) : { rating: null, notes: "", tags: [] };
  const savedCount = Object.values(saves).filter((s) => s === "saved").length;
  const failed = order.filter((b) => saves[b.id] === "error");

  const setDraft = useCallback(
    (patch: Partial<Draft>) => {
      if (!book) return;
      setDrafts((d) => ({
        ...d,
        [book.id]: { ...(d[book.id] ?? fromBook(book)), ...patch },
      }));
    },
    [book],
  );

  const save = useCallback(async (b: Book, d: Draft) => {
    setSaves((s) => ({ ...s, [b.id]: "saving" }));
    try {
      await apiFetch(`/api/books/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ rating: d.rating, notes: d.notes.trim() || null, tags: d.tags }),
      });
      setSaves((s) => ({ ...s, [b.id]: "saved" }));
      const skipped = readSkipped();
      if (skipped.delete(b.id)) writeSkipped(skipped);
    } catch {
      setSaves((s) => ({ ...s, [b.id]: "error" }));
    }
  }, []);

  const skip = useCallback(() => {
    if (!book) return;
    if (saves[book.id] !== "saved") {
      const skipped = readSkipped();
      skipped.add(book.id);
      writeSkipped(skipped);
    }
    setPos((p) => p + 1);
  }, [book, saves]);

  const next = useCallback(() => {
    if (!book) return;
    const changed =
      draft.rating !== book.rating ||
      draft.notes.trim() !== (book.notes ?? "") ||
      draft.tags.join("\n") !== book.tags.join("\n");
    if (changed) save(book, draft);
    else if (saves[book.id] !== "saved") return skip();
    setPos((p) => p + 1);
    (document.activeElement as HTMLElement | null)?.blur();
  }, [book, draft, save, saves, skip]);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const back = useCallback(() => setPos((p) => Math.max(0, p - 1)), []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if (typing) {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          // Let a half-typed tag commit before saving.
          setTimeout(() => nextRef.current());
        } else if (e.key === "Escape") {
          (e.target as HTMLElement).blur();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const r = draft.rating;
      if (/^[1-5]$/.test(e.key)) setDraft({ rating: Number(e.key) });
      else if (e.key === "0") setDraft({ rating: null });
      else if (e.key === "h" || e.key === ".") {
        if (r !== null) setDraft({ rating: Number.isInteger(r) ? (r === 5 ? 4.5 : r + 0.5) : r - 0.5 });
      } else if (e.key === "n") {
        e.preventDefault();
        notesRef.current?.focus();
      } else if (e.key === "t") {
        e.preventDefault();
        tagsRef.current?.focus();
      } else if (e.key === "Enter") {
        e.preventDefault();
        next();
      } else if (e.key === "s" || e.key === "ArrowRight") skip();
      else if (e.key === "b" || e.key === "ArrowLeft") back();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft.rating, next, skip, back, setDraft]);

  if (order.length === 0) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-display text-3xl">All caught up</h1>
        <p className="mt-2 text-[var(--ink-muted)]">Every book you&rsquo;ve read has a rating.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pb-16 sm:px-8">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="font-display text-2xl">Rate &amp; review</h1>
        <p className="text-sm text-[var(--ink-muted)] tabular-nums">
          {Math.min(pos + 1, order.length)} of {order.length}
          {savedCount > 0 && <> · {savedCount} saved</>}
        </p>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--paper-sunk)]">
        <div
          className="h-full bg-[var(--accent)] transition-[width]"
          style={{ width: `${(Math.min(pos, order.length) / order.length) * 100}%` }}
        />
      </div>

      {failed.length > 0 && (
        <p className="mt-4 text-sm text-[var(--danger)]">
          Couldn&rsquo;t save{" "}
          {failed.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ", "}
              <button type="button" className="underline" onClick={() => setPos(order.indexOf(b))}>
                {b.title}
              </button>
            </span>
          ))}
          . Open it and press Save again.
        </p>
      )}

      {book ? (
        <div className="paper-card mt-6 p-5 sm:p-6">
          <div className="flex gap-5">
            <BookCover key={book.id} book={book} size="M" className="w-24 shrink-0 sm:w-32" />
            <div className="min-w-0">
              <Link href={`/book/${book.id}`} target="_blank" className="font-display text-2xl leading-tight hover:underline">
                {book.title}
              </Link>
              <p className="mt-1 text-[var(--ink-muted)]">{book.authors}</p>
              <p className="mt-2 text-sm text-[var(--ink-faint)]">
                {book.status === "dnf" ? "Didn’t finish" : "Read"}
                {book.finishedOn
                  ? ` ${book.finishedOn}`
                  : book.yearRead
                    ? ` ${book.yearReadApprox ? "around " : ""}${book.yearRead}`
                    : ""}
                {book.genre && ` · ${book.genre}`}
              </p>
              {saves[book.id] && (
                <p className={`mt-2 text-sm ${saves[book.id] === "error" ? "text-[var(--danger)]" : "text-[var(--ink-faint)]"}`}>
                  {saves[book.id] === "saving" ? "Saving…" : saves[book.id] === "saved" ? "Saved" : "Didn’t save"}
                </p>
              )}
            </div>
          </div>

          <div className="mt-6">
            <Stars value={draft.rating} onChange={(rating) => setDraft({ rating })} />
          </div>

          <textarea
            ref={notesRef}
            value={draft.notes}
            onChange={(e) => setDraft({ notes: e.target.value })}
            placeholder="Notes or a quick review (optional)"
            className="field mt-4 min-h-28"
          />

          <div className="mt-3">
            <TagInput
              key={book.id}
              value={draft.tags}
              onChange={(tags) => setDraft({ tags })}
              suggestions={allTags}
              inputRef={tagsRef}
            />
          </div>

          <div className="mt-4 flex gap-2">
            <button type="button" onClick={back} disabled={pos === 0} className="btn">
              Back
            </button>
            <button type="button" onClick={skip} className="btn flex-1">
              Skip
            </button>
            <button type="button" onClick={next} className="btn btn-primary flex-1">
              Save &amp; next
            </button>
          </div>
        </div>
      ) : (
        <div className="paper-card mt-6 p-6 text-center">
          <p className="font-display text-xl">End of the pile</p>
          <p className="mt-1 text-[var(--ink-muted)]">
            {savedCount} saved this session. Skipped books come back last next time.
          </p>
          <button type="button" onClick={back} className="btn mt-4">
            Back
          </button>
        </div>
      )}

      <p className="mt-4 hidden text-center text-sm text-[var(--ink-faint)] sm:block">
        <Kbd>1</Kbd>–<Kbd>5</Kbd> stars · <Kbd>H</Kbd> half · <Kbd>0</Kbd> clear · <Kbd>N</Kbd> notes · <Kbd>T</Kbd> tags ·{" "}
        <Kbd>Enter</Kbd> save &amp; next (<Kbd>⌘ Enter</Kbd> while typing) · <Kbd>S</Kbd> skip · <Kbd>←</Kbd> back
      </p>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-[var(--rule)] bg-[var(--paper-sunk)] px-1 font-sans text-xs">{children}</kbd>
  );
}
