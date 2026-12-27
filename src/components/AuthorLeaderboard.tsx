"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { authorSlug, splitAuthors } from "@/lib/constants";

export type ReadEntry = { authors: string; year: number | null; approx: boolean };

type Mode = "all" | "since" | "only";

export function AuthorLeaderboard({ reads, years }: { reads: ReadEntry[]; years: number[] }) {
  const [mode, setMode] = useState<Mode>(years.length ? "since" : "all");
  const [year, setYear] = useState<number>(years[0] ?? new Date().getFullYear());

  const top = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of reads) {
      if (mode !== "all") {
        if (!r.year || r.approx) continue;
        if (mode === "since" ? r.year < year : r.year !== year) continue;
      }
      for (const a of splitAuthors(r.authors)) counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  }, [reads, mode, year]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-muted)]">
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as Mode)}
          className="rounded border border-[var(--rule-strong)] bg-transparent px-2 py-1 text-[var(--ink)]"
          aria-label="Period"
        >
          <option value="all">All time</option>
          {years.length > 0 && <option value="since">Since</option>}
          {years.length > 0 && <option value="only">Only in</option>}
        </select>
        {mode !== "all" && (
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded border border-[var(--rule-strong)] bg-transparent px-2 py-1 text-[var(--ink)] tabular-nums"
            aria-label="Year"
          >
            {[...years].reverse().map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        )}
      </div>
      {top.length === 0 ? (
        <p className="text-[var(--ink-faint)] italic">Nothing read in that stretch yet.</p>
      ) : (
        <ol className="columns-1 gap-10 sm:columns-2">
          {top.map(([name, n], i) => (
            <li key={name} className="break-inside-avoid">
              <Link href={`/authors/${authorSlug(name)}`} className="group flex items-baseline gap-2 py-1">
                <span className="w-6 text-[var(--ink-faint)] tabular-nums">{i + 1}.</span>
                <span className="group-hover:text-[var(--accent)]">{name}</span>
                <span className="leader" />
                <span className="tabular-nums">{n}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
