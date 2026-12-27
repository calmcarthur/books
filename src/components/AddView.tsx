"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { titleKey } from "@/lib/constants";
import type { LookupResult } from "@/lib/types";
import { BookCover } from "./BookCover";
import { BookForm } from "./BookForm";
import { useEditMode } from "./EditMode";
import { BulkAdd } from "./BulkAdd";

export type LibraryIndex = { id: string; title: string }[];

type Props = { genres: string[]; allTags: string[]; library: LibraryIndex; photoEnabled: boolean };

export function AddView({ genres, allTags, library, photoEnabled }: Props) {
  const { editing, openUnlock } = useEditMode();
  const [tab, setTab] = useState<"search" | "list" | "photo">("search");
  const owned = useMemo(() => new Map(library.map((b) => [titleKey(b.title), b.id])), [library]);

  if (!editing) {
    return (
      <div className="rise mx-auto max-w-md py-16 text-center">
        <h1 className="font-display text-4xl">Add books</h1>
        <p className="mt-3 text-[var(--ink-muted)] italic">Adding books needs edit mode.</p>
        <button type="button" onClick={openUnlock} className="btn btn-primary mt-6">
          Unlock editing
        </button>
      </div>
    );
  }

  return (
    <div className="rise mx-auto max-w-3xl">
      <h1 className="font-display text-center text-4xl">Add books</h1>
      <div className="mt-5 flex justify-center gap-6 border-b border-[var(--rule)] text-[var(--ink-muted)]">
        {(
          [
            ["search", "Search"],
            ["list", "From a list"],
            ["photo", "From a photo"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`-mb-px border-b-2 pb-2 text-lg transition-colors ${
              tab === key ? "border-[var(--accent)] text-[var(--ink)]" : "border-transparent hover:text-[var(--ink)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "search" && <SearchAdd genres={genres} allTags={allTags} owned={owned} />}
      {tab === "list" && <BulkAdd key="list" mode="list" genres={genres} allTags={allTags} owned={owned} enabled={photoEnabled} />}
      {tab === "photo" && <BulkAdd key="photo" mode="photo" genres={genres} allTags={allTags} owned={owned} enabled={photoEnabled} />}
    </div>
  );
}

function SearchAdd({
  genres,
  allTags,
  owned,
}: {
  genres: string[];
  allTags: string[];
  owned: Map<string, string>;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<LookupResult[]>([]);
  const [didYouMean, setDidYouMean] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ result?: LookupResult; title?: string } | null>(null);
  const [added, setAdded] = useState<{ id: string; title: string }[]>([]);
  const latest = useRef(0);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const id = ++latest.current;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await apiFetch<{ results: LookupResult[]; didYouMean?: string | null }>(
          `/api/lookup?q=${encodeURIComponent(query)}`,
        );
        if (id === latest.current) {
          setResults(data.results);
          setDidYouMean(data.didYouMean ?? null);
        }
      } catch (err) {
        if (id === latest.current) setError(err instanceof Error ? err.message : "Search failed");
      } finally {
        if (id === latest.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const query = q.trim();

  return (
    <div className="mt-6">
      <div className="relative">
        <input
          type="search"
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim().length < 2) setResults([]);
          }}
          placeholder="Start typing a title or author…"
          className="field py-3 pl-10 text-lg"
        />
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg text-[var(--ink-faint)]">⌕</span>
      </div>

      {added.length > 0 && (
        <p className="mt-3 text-sm text-[var(--ink-muted)]">
          Added{" "}
          {added.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ", "}
              <Link href={`/book/${b.id}`} className="link italic">
                {b.title}
              </Link>
            </span>
          ))}
          .
        </p>
      )}

      <div className="mt-4">
        {loading && results.length === 0 && <p className="py-3 text-[var(--ink-faint)] italic">Searching the stacks…</p>}
        {error && <p className="py-3 text-[var(--danger)]">{error}</p>}
        {!loading && query.length >= 2 && results.length === 0 && !error && (
          <p className="py-3 text-[var(--ink-faint)] italic">Nothing found.</p>
        )}
        {didYouMean && results.length > 0 && (
          <p className="pt-3 text-sm text-[var(--ink-muted)] italic">Showing results for {didYouMean}</p>
        )}
        <ul className={`divide-y divide-[var(--rule)]/70 transition-opacity ${loading ? "opacity-60" : ""}`}>
          {results.map((r, i) => {
            const existingId = owned.get(titleKey(r.title));
            return (
              <li key={`${r.olWorkKey ?? r.title}-${i}`} className="flex items-center gap-4 py-3">
                <button type="button" onClick={() => setPicked({ result: r })} className="w-12 shrink-0">
                  <BookCover book={r} size="S" />
                </button>
                <button type="button" onClick={() => setPicked({ result: r })} className="min-w-0 flex-1 text-left">
                  <span className="font-display block truncate text-xl">{r.title}</span>
                  <span className="block truncate text-[var(--ink-muted)] italic">
                    {r.authors || "Unknown author"}
                    {r.firstPublished ? ` · ${r.firstPublished}` : ""}
                  </span>
                </button>
                {existingId ? (
                  <Link href={`/book/${existingId}`} className="smallcaps shrink-0 text-xs text-[var(--ink-faint)] hover:text-[var(--ink)]">
                    On the shelf
                  </Link>
                ) : (
                  <button type="button" onClick={() => setPicked({ result: r })} className="btn shrink-0">
                    Add
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {query.length >= 2 && (
          <button type="button" onClick={() => setPicked({ title: query })} className="link mt-4 text-sm text-[var(--ink-muted)]">
            Can’t find it? Enter “{query}” by hand
          </button>
        )}
      </div>

      {picked && (
        <BookForm
          fromLookup={picked.result}
          initialTitle={picked.title}
          genres={genres}
          allTags={allTags}
          onClose={() => setPicked(null)}
          onSaved={(book) => {
            setPicked(null);
            setAdded((a) => [...a, { id: book.id, title: book.title }]);
            setQ("");
            setResults([]);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
