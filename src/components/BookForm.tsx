"use client";

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "@/lib/api-client";
import {
  OWNERSHIP_LABEL,
  OWNERSHIP_ORDER,
  STATUS_LABEL,
  STATUS_ORDER,
  todayISO,
} from "@/lib/constants";
import type { BookDetail, BookInput, LookupResult, Status } from "@/lib/types";
import { BookCover } from "./BookCover";
import { CoverPicker } from "./CoverPicker";
import { Stars } from "./bits";

const EMPTY: BookInput = {
  title: "",
  authors: "",
  status: "want",
  ownership: "owned",
  isClassic: false,
  genre: null,
  series: null,
  seriesNumber: null,
  yearRead: null,
  yearReadApprox: false,
  finishedOn: null,
  rating: null,
  notes: null,
  coverId: null,
  coverUrl: null,
  olWorkKey: null,
  isbn: null,
  pages: null,
  firstPublished: null,
  copies: 1,
  description: null,
  tags: [],
};

function toForm(book?: BookDetail): BookInput {
  if (!book) return EMPTY;
  const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = book;
  return rest;
}

function lookupFields(r: LookupResult): Partial<BookInput> {
  return {
    title: r.title,
    coverId: r.coverId,
    coverUrl: r.coverUrl,
    olWorkKey: r.olWorkKey,
    isbn: r.isbn,
    pages: r.pages,
    firstPublished: r.firstPublished,
    description: r.description,
    ...(r.authors ? { authors: r.authors } : {}),
    ...(r.genre ? { genre: r.genre } : {}),
    ...(r.series ? { series: r.series, seriesNumber: r.seriesNumber } : {}),
  };
}

type Guess = { genre: string | null; series: string | null; seriesNumber: number | null; isClassic: boolean };

type Props = {
  book?: BookDetail;
  /** Prefill a new book from a search result. */
  fromLookup?: LookupResult;
  initialTitle?: string;
  genres: string[];
  allTags: string[];
  onClose: () => void;
  onSaved: (book: BookDetail) => void;
};

export function BookForm({ book, fromLookup, initialTitle, genres, allTags, onClose, onSaved }: Props) {
  const [form, setForm] = useState<BookInput>(() =>
    book ? toForm(book) : { ...EMPTY, ...(fromLookup ? lookupFields(fromLookup) : { title: initialTitle ?? "" }) },
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLookup, setShowLookup] = useState(!book && !fromLookup && initialTitle == null);
  const [guessing, setGuessing] = useState(Boolean(fromLookup && !fromLookup.genre));
  const [pickingCover, setPickingCover] = useState(false);

  const set = <K extends keyof BookInput>(key: K, value: BookInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function setStatus(status: Status) {
    setForm((f) => {
      if (status === "read" && f.status !== "read" && !f.finishedOn) {
        const today = todayISO();
        return { ...f, status, finishedOn: today, yearRead: Number(today.slice(0, 4)), yearReadApprox: false };
      }
      return { ...f, status };
    });
  }

  async function fillDetails(r: LookupResult) {
    const tasks: Promise<void>[] = [];
    if (r.olWorkKey && !r.description) {
      tasks.push(
        apiFetch<{ description: string | null }>(`/api/lookup?work=${r.olWorkKey}`)
          .then(({ description }) => {
            if (description) setForm((f) => (f.olWorkKey === r.olWorkKey ? { ...f, description } : f));
          })
          .catch(() => {}),
      );
    }
    if (!book && !r.genre) {
      tasks.push(
        apiFetch<{ book: Guess | null }>("/api/classify", {
          method: "POST",
          body: JSON.stringify({ title: r.title, authors: r.authors }),
        })
          .then(({ book: g }) => {
            if (!g) return;
            setForm((f) =>
              f.title !== r.title
                ? f
                : {
                    ...f,
                    genre: f.genre ?? g.genre,
                    series: f.series ?? g.series,
                    seriesNumber: f.seriesNumber ?? g.seriesNumber,
                    isClassic: f.isClassic || g.isClassic,
                  },
            );
          })
          .catch(() => {}),
      );
    }
    await Promise.all(tasks);
    setGuessing(false);
  }

  useEffect(() => {
    // State updates in fillDetails only happen once its requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fromLookup) void fillDetails(fromLookup);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyLookup(r: LookupResult) {
    setForm((f) => ({ ...f, ...lookupFields(r) }));
    setShowLookup(false);
    setGuessing(!book && !r.genre);
    void fillDetails(r);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = book
        ? await apiFetch<{ book: BookDetail }>(`/api/books/${book.id}`, {
            method: "PATCH",
            body: JSON.stringify(form),
          })
        : await apiFetch<{ book: BookDetail }>("/api/books", {
            method: "POST",
            body: JSON.stringify(form),
          });
      onSaved(res.book);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-stretch justify-center bg-[var(--ink)]/30 backdrop-blur-[2px] sm:items-center sm:p-6">
      <form
        onSubmit={handleSubmit}
        className="paper-card rise flex max-h-[100dvh] w-full max-w-2xl flex-col overflow-hidden rounded-none sm:max-h-[92dvh] sm:rounded-md"
      >
        <div className="flex items-center justify-between border-b border-[var(--rule)] px-5 py-3">
          <h2 className="font-display text-2xl">{book ? "Edit entry" : "A new book"}</h2>
          <button type="button" onClick={onClose} className="text-2xl text-[var(--ink-faint)]" aria-label="Close">
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {showLookup ? (
            <Lookup onPick={applyLookup} onManual={() => setShowLookup(false)} initial={book?.title ?? ""} />
          ) : (
            <button
              type="button"
              onClick={() => setShowLookup(true)}
              className="link mb-4 text-sm text-[var(--ink-muted)]"
            >
              Search Open Library to fill in details
            </button>
          )}

          <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
            <div className="mx-auto w-28 sm:w-full">
              <BookCover book={{ ...form, title: form.title || "Untitled", authors: form.authors || "" }} />
              <button
                type="button"
                onClick={() => setPickingCover(true)}
                className="link mt-2 block w-full text-center text-xs text-[var(--ink-muted)]"
              >
                {form.coverId || form.coverUrl ? "Change cover" : "Add a cover"}
              </button>
            </div>

            <div className="grid gap-3">
              <div>
                <label className="label">Title</label>
                <input className="field" value={form.title} onChange={(e) => set("title", e.target.value)} required />
              </div>
              <div>
                <label className="label">Author(s), comma separated</label>
                <input className="field" value={form.authors} onChange={(e) => set("authors", e.target.value)} required />
              </div>
              <div>
                <label className="label">Status</label>
                <Segmented
                  options={STATUS_ORDER.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
                  value={form.status}
                  onChange={(v) => setStatus(v as Status)}
                />
              </div>
              <div>
                <label className="label">Ownership</label>
                <Segmented
                  options={OWNERSHIP_ORDER.map((o) => ({ value: o, label: OWNERSHIP_LABEL[o] }))}
                  value={form.ownership}
                  onChange={(v) => set("ownership", v as BookInput["ownership"])}
                />
                {form.ownership === "owned" && (
                  <div className="mt-2 flex items-center gap-2 text-sm text-[var(--ink-muted)]">
                    <span>Copies</span>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => set("copies", Math.max(1, form.copies - 1))}
                      disabled={form.copies <= 1}
                      aria-label="One fewer copy"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-[var(--ink)] tabular-nums">{form.copies}</span>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => set("copies", Math.min(99, form.copies + 1))}
                      aria-label="One more copy"
                    >
                      +
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Genre{guessing && <span className="ml-2 normal-case italic">guessing…</span>}</label>
              <input
                className="field"
                list="genre-options"
                value={form.genre ?? ""}
                onChange={(e) => set("genre", e.target.value || null)}
              />
              <datalist id="genre-options">
                {genres.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-[1fr_70px] gap-2">
              <div>
                <label className="label">Series</label>
                <input className="field" value={form.series ?? ""} onChange={(e) => set("series", e.target.value || null)} />
              </div>
              <div>
                <label className="label">#</label>
                <input
                  className="field"
                  inputMode="decimal"
                  value={form.seriesNumber ?? ""}
                  onChange={(e) => set("seriesNumber", e.target.value === "" ? null : Number(e.target.value))}
                />
              </div>
            </div>
            <div>
              <label className="label">Finished on</label>
              <input
                type="date"
                className="field"
                value={form.finishedOn ?? ""}
                onChange={(e) => {
                  const v = e.target.value || null;
                  setForm((f) => ({
                    ...f,
                    finishedOn: v,
                    ...(v ? { yearRead: Number(v.slice(0, 4)), yearReadApprox: false } : {}),
                  }));
                }}
              />
            </div>
            <div>
              <label className="label">Year read</label>
              <div className="flex items-center gap-3">
                <input
                  className="field w-24"
                  inputMode="numeric"
                  value={form.yearRead ?? ""}
                  onChange={(e) => set("yearRead", e.target.value === "" ? null : Number(e.target.value))}
                />
                <label className="flex items-center gap-1.5 text-sm text-[var(--ink-muted)]">
                  <input
                    type="checkbox"
                    checked={form.yearReadApprox}
                    onChange={(e) => set("yearReadApprox", e.target.checked)}
                  />
                  or earlier
                </label>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <div>
              <label className="label">Rating</label>
              <Stars value={form.rating} onChange={(v) => set("rating", v)} />
            </div>
            <label className="flex items-center gap-2 pt-4 text-[var(--ink-muted)]">
              <input type="checkbox" checked={form.isClassic} onChange={(e) => set("isClassic", e.target.checked)} />
              A classic
            </label>
          </div>

          <div className="mt-4">
            <label className="label">Tags</label>
            <TagInput value={form.tags} onChange={(t) => set("tags", t)} suggestions={allTags} />
          </div>

          <div className="mt-4">
            <label className="label">Notes</label>
            <textarea
              className="field min-h-24"
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value || null)}
              placeholder="Thoughts, quotes, who lent it to you…"
            />
          </div>

          {form.description && (
            <details className="mt-4 text-sm text-[var(--ink-muted)]">
              <summary className="cursor-pointer">Description (from lookup)</summary>
              <p className="mt-2 whitespace-pre-line">{form.description}</p>
            </details>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-[var(--rule)] px-5 py-3">
          {error && <p className="flex-1 text-sm text-[var(--danger)]">{error}</p>}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="btn">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Saving…" : book ? "Save" : "Add to library"}
            </button>
          </div>
        </div>
      </form>

      {pickingCover && (
        <CoverPicker
          title={form.title}
          authors={form.authors}
          workKey={form.olWorkKey}
          onClose={() => setPickingCover(false)}
          onPick={(choice) => {
            setForm((f) => ({ ...f, ...choice }));
            setPickingCover(false);
          }}
        />
      )}
    </div>,
    document.body,
  );
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="chip"
          data-active={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Lookup({
  initial,
  onPick,
  onManual,
}: {
  initial: string;
  onPick: (r: LookupResult) => void;
  onManual: () => void;
}) {
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<LookupResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const id = ++latest.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<{ results: LookupResult[] }>(
          `/api/lookup?q=${encodeURIComponent(q.trim())}`,
        );
        if (id === latest.current) setResults(data.results);
      } catch (err) {
        if (id === latest.current) setError(err instanceof Error ? err.message : "Lookup failed");
      } finally {
        if (id === latest.current) setLoading(false);
      }
    }, 400);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="mb-5 rounded-md border border-[var(--rule)] bg-[var(--paper)] p-3">
      <label className="label">Find a book</label>
      <input
        className="field"
        autoFocus
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          if (e.target.value.trim().length < 2) setResults([]);
        }}
        placeholder="Title, author, or both…"
      />
      <div className="mt-2 max-h-72 overflow-y-auto">
        {loading && <p className="py-2 text-sm text-[var(--ink-faint)] italic">Searching the stacks…</p>}
        {error && <p className="py-2 text-sm text-[var(--danger)]">{error}</p>}
        {!loading && q.trim().length >= 2 && results.length === 0 && !error && (
          <p className="py-2 text-sm text-[var(--ink-faint)] italic">Nothing found.</p>
        )}
        {results.map((r, i) => (
          <button
            key={`${r.olWorkKey ?? r.title}-${i}`}
            type="button"
            onClick={() => onPick(r)}
            className="flex w-full items-center gap-3 rounded px-1 py-2 text-left hover:bg-[var(--paper-sunk)]"
          >
            <BookCover book={r} size="S" className="w-9 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{r.title}</span>
              <span className="block truncate text-sm text-[var(--ink-muted)]">
                {r.authors || "Unknown author"}
                {r.firstPublished ? ` · ${r.firstPublished}` : ""}
                {r.source === "google" ? " · Google Books" : ""}
              </span>
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onManual} className="link mt-1 text-sm text-[var(--ink-muted)]">
        Enter details by hand instead
      </button>
    </div>
  );
}

function TagInput({
  value,
  onChange,
  suggestions,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
}) {
  const [draft, setDraft] = useState("");

  function add(tag: string) {
    const t = tag.trim();
    if (!t || value.some((v) => v.toLowerCase() === t.toLowerCase())) return;
    onChange([...value, t]);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  const open = suggestions.filter(
    (s) =>
      !value.some((v) => v.toLowerCase() === s.toLowerCase()) &&
      s.toLowerCase().includes(draft.toLowerCase()),
  );

  return (
    <div>
      <div className="field flex flex-wrap items-center gap-1.5 py-1.5">
        {value.map((t) => (
          <span key={t} className="chip" data-active="true">
            {t}
            <button type="button" onClick={() => onChange(value.filter((v) => v !== t))} aria-label={`Remove ${t}`}>
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          placeholder={value.length ? "" : "good recs, lent out…"}
          className="min-w-24 flex-1 bg-transparent outline-none placeholder:text-[var(--ink-faint)] placeholder:italic"
        />
      </div>
      {open.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {open.slice(0, 12).map((s) => (
            <button key={s} type="button" className="chip" onClick={() => add(s)}>
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
