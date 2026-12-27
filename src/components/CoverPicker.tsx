"use client";

import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { apiFetch } from "@/lib/api-client";
import { splitAuthors } from "@/lib/constants";
import type { LookupResult } from "@/lib/types";
import { BookCover } from "./BookCover";

export type CoverChoice = { coverId: number | null; coverUrl: string | null };

type Props = {
  title: string;
  authors: string;
  workKey: string | null;
  onPick: (choice: CoverChoice) => void;
  onClose: () => void;
};

async function findCovers(q: string): Promise<LookupResult[]> {
  const data = await apiFetch<{ results: LookupResult[] }>(`/api/lookup?q=${encodeURIComponent(q)}`);
  return data.results.filter((r) => r.coverId || r.coverUrl);
}

export function CoverPicker({ title, authors, workKey, onPick, onClose }: Props) {
  const [editions, setEditions] = useState<number[] | null>(workKey ? null : []);
  const [q, setQ] = useState(`${title} ${splitAuthors(authors)[0] ?? ""}`.trim());
  const [results, setResults] = useState<LookupResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const initialQuery = `${title} ${splitAuthors(authors)[0] ?? ""}`.trim();
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let ids: number[] = [];
      if (workKey) {
        ids = await apiFetch<{ coverIds: number[] }>(`/api/lookup/covers?work=${workKey}`)
          .then((d) => d.coverIds)
          .catch(() => []);
        if (cancelled) return;
        setEditions(ids);
      }
      if (ids.length === 0 && initialQuery.length >= 2) {
        const found = await findCovers(initialQuery).catch(() => []);
        if (!cancelled) setResults(found);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [workKey, initialQuery]);

  async function search(e?: FormEvent) {
    e?.preventDefault();
    if (q.trim().length < 2) return;
    setSearching(true);
    setError(null);
    try {
      setResults(await findCovers(q.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  }

  function submitUrl(e: FormEvent) {
    e.preventDefault();
    if (!/^https?:\/\/\S+$/i.test(url.trim())) {
      setError("That doesn’t look like an image link.");
      return;
    }
    onPick({ coverId: null, coverUrl: url.trim() });
  }

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[var(--ink)]/40 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="paper-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-t-lg p-5 sm:rounded-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-baseline justify-between">
          <h3 className="font-display text-2xl">Choose a cover</h3>
          <button type="button" onClick={onClose} className="text-2xl text-[var(--ink-faint)]" aria-label="Close">
            ×
          </button>
        </div>

        {workKey && (
          <section className="mt-4">
            <h4 className="smallcaps text-sm text-[var(--ink-faint)]">Editions of this book</h4>
            {!editions && <p className="mt-2 text-sm text-[var(--ink-faint)] italic">Fetching editions…</p>}
            {editions?.length === 0 && <p className="mt-2 text-sm text-[var(--ink-faint)] italic">No edition covers on file.</p>}
            <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6">
              {editions?.map((id) => (
                <button key={id} type="button" onClick={() => onPick({ coverId: id, coverUrl: null })} className="transition-transform hover:-translate-y-0.5">
                  <BookCover book={{ title: "", authors: "", coverId: id, coverUrl: null }} size="M" />
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="mt-6">
          <h4 className="smallcaps text-sm text-[var(--ink-faint)]">Search for a cover</h4>
          <form onSubmit={search} className="mt-2 flex gap-2">
            <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title and author…" />
            <button type="submit" className="btn shrink-0" disabled={searching}>
              {searching ? "…" : "Search"}
            </button>
          </form>
          {results?.length === 0 && <p className="mt-2 text-sm text-[var(--ink-faint)] italic">No covers found.</p>}
          <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-6">
            {results?.map((r, i) => (
              <button
                key={`${r.olWorkKey ?? r.coverUrl}-${i}`}
                type="button"
                onClick={() => onPick({ coverId: r.coverId, coverUrl: r.coverId ? null : r.coverUrl })}
                className="text-left transition-transform hover:-translate-y-0.5"
                title={`${r.title} — ${r.authors}`}
              >
                <BookCover book={r} size="M" />
                <span className="mt-1 line-clamp-2 block text-[0.7rem] leading-tight text-[var(--ink-muted)]">{r.title}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <h4 className="smallcaps text-sm text-[var(--ink-faint)]">Or paste an image link</h4>
          <form onSubmit={submitUrl} className="mt-2 flex gap-2">
            <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" />
            <button type="submit" className="btn shrink-0">
              Use
            </button>
          </form>
        </section>

        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}

        <button
          type="button"
          onClick={() => onPick({ coverId: null, coverUrl: null })}
          className="link mt-6 text-sm text-[var(--ink-muted)]"
        >
          Use the plain cloth cover instead
        </button>
      </div>
    </div>,
    document.body,
  );
}
