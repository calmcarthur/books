"use client";

import Link from "next/link";
import { useState } from "react";
import { BookCover } from "./BookCover";
import { useEditMode } from "./EditMode";

type Pickable = {
  id: string;
  title: string;
  authors: string;
  coverId: number | null;
  coverUrl: string | null;
  owned: boolean;
};

/** The spreadsheet's "Random From Reading List", as a button. */
export function RandomPick({ books }: { books: Pickable[] }) {
  const [ownedOnly, setOwnedOnly] = useState(true);
  const [pick, setPick] = useState<Pickable | null>(null);
  const pool = ownedOnly ? books.filter((b) => b.owned) : books;

  function draw() {
    if (!pool.length) return;
    let next = pool[Math.floor(Math.random() * pool.length)];
    if (pool.length > 1 && next.id === pick?.id) next = pool[(pool.indexOf(next) + 1) % pool.length];
    setPick(next);
  }

  return (
    <section className="paper-card mx-auto mt-12 max-w-xl p-6 text-center">
      <h2 className="font-display text-2xl italic">What to read next?</h2>
      <p className="mt-1 text-sm text-[var(--ink-muted)]">
        Draw at random from {pool.length} books on the reading list.
      </p>
      <div className="mt-4 flex items-center justify-center gap-4">
        <button type="button" onClick={draw} className="btn btn-primary" disabled={!pool.length}>
          {pick ? "Draw again" : "Pick for me"}
        </button>
        <label className="flex items-center gap-2 text-sm text-[var(--ink-muted)]">
          <input type="checkbox" checked={ownedOnly} onChange={(e) => setOwnedOnly(e.target.checked)} />
          Only books I own
        </label>
      </div>
      {pick && (
        <Link key={pick.id} href={`/book/${pick.id}`} className="rise mt-6 flex items-center gap-4 text-left">
          <BookCover book={pick} className="w-20 shrink-0" />
          <span>
            <span className="font-display block text-2xl">{pick.title}</span>
            <span className="text-[var(--ink-muted)] italic">{pick.authors}</span>
          </span>
        </Link>
      )}
    </section>
  );
}

export function ExportButton() {
  const { editing } = useEditMode();
  if (!editing) return null;
  return (
    <div className="mt-14 text-center">
      <a href="/api/export" className="btn" download>
        Download the library as CSV
      </a>
      <p className="mt-2 text-sm text-[var(--ink-faint)] italic">Opens in Excel or Numbers.</p>
    </div>
  );
}
