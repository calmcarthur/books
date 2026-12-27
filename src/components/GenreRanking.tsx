"use client";

import Link from "next/link";
import { useState } from "react";

export type GenreRow = { genre: string; read: number; toRead: number };

const SHOWN = 10;

export function GenreRanking({ rows }: { rows: GenreRow[] }) {
  const [all, setAll] = useState(false);
  const ranked = rows.filter((r) => r.read + r.toRead > 0).sort((a, b) => b.read + b.toRead - (a.read + a.toRead));
  const max = Math.max(...ranked.map((r) => r.read + r.toRead), 1);
  const shown = all ? ranked : ranked.slice(0, SHOWN);

  return (
    <div>
      <div className="mb-3 flex justify-end gap-4 text-sm text-[var(--ink-muted)]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--status-read)] opacity-80" /> read
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--status-want)] opacity-60" /> to read
        </span>
      </div>
      <ul className="grid gap-1">
        {shown.map((r) => (
          <li key={r.genre}>
            <Link
              href={`/?genre=${encodeURIComponent(r.genre)}`}
              className="group grid grid-cols-[minmax(0,9rem)_1fr_4.5rem] items-center gap-3 py-1 sm:grid-cols-[13rem_1fr_6rem]"
            >
              <span className="truncate group-hover:text-[var(--accent)]">{r.genre}</span>
              <span className="flex h-3 overflow-hidden rounded-sm bg-[var(--paper-sunk)]">
                <span className="h-full bg-[var(--status-read)] opacity-80" style={{ width: `${(r.read / max) * 100}%` }} />
                <span className="h-full bg-[var(--status-want)] opacity-60" style={{ width: `${(r.toRead / max) * 100}%` }} />
              </span>
              <span className="text-right text-sm text-[var(--ink-muted)] tabular-nums">
                {r.read}
                <span className="text-[var(--ink-faint)]"> / {r.read + r.toRead}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {ranked.length > SHOWN && (
        <button type="button" onClick={() => setAll(!all)} className="link mt-3 text-sm text-[var(--ink-muted)]">
          {all ? "Show fewer" : `Show all ${ranked.length}`}
        </button>
      )}
    </div>
  );
}
