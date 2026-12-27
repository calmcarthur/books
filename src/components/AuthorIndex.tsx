"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { authorSlug } from "@/lib/constants";

export type AuthorEntry = { name: string; total: number; read: number; reading: number };

const surname = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1] ?? name;
};

export function AuthorIndex({ authors }: { authors: AuthorEntry[] }) {
  const searchParams = useSearchParams();
  const [q, setQ] = useState(() => searchParams.get("q") ?? "");
  const [sort, setSort] = useState<"name" | "most">(() => (searchParams.get("sort") === "most" ? "most" : "name"));

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort === "most") params.set("sort", "most");
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `/authors?${qs}` : "/authors");
  }, [q, sort]);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = authors
      .filter((a) => !needle || a.name.toLowerCase().includes(needle))
      .sort((a, b) =>
        sort === "most"
          ? b.total - a.total || surname(a.name).localeCompare(surname(b.name))
          : surname(a.name).localeCompare(surname(b.name)) || a.name.localeCompare(b.name),
      );
    if (sort === "most") return [{ letter: "", authors: list }];
    const out: { letter: string; authors: AuthorEntry[] }[] = [];
    for (const a of list) {
      const letter = surname(a.name)[0]?.toUpperCase() ?? "#";
      const last = out[out.length - 1];
      if (last?.letter === letter) last.authors.push(a);
      else out.push({ letter, authors: [a] });
    }
    return out;
  }, [authors, q, sort]);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="text-center">
        <h1 className="font-display text-3xl">Index of Authors</h1>
        <p className="mt-1 text-[var(--ink-muted)] italic">{authors.length} authors</p>
      </div>

      <div className="sticky top-0 z-20 -mx-4 mt-6 flex items-center gap-3 bg-[var(--paper)]/92 px-4 py-3 backdrop-blur sm:-mx-8 sm:px-8">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find an author…"
          className="field flex-1"
        />
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as "name" | "most")}
          className="bg-transparent text-sm outline-none"
        >
          <option value="name">A–Z</option>
          <option value="most">Most books</option>
        </select>
      </div>

      {groups.map((g) => (
        <section key={g.letter || "all"} className="mt-6">
          {g.letter && (
            <h2 className="font-display mb-2 border-b border-[var(--rule)] pb-1 text-2xl text-[var(--accent)] italic">
              {g.letter}
            </h2>
          )}
          <ul className="columns-1 gap-10 sm:columns-2">
            {g.authors.map((a) => (
              <li key={a.name} className="break-inside-avoid">
                <Link
                  href={`/authors/${authorSlug(a.name)}`}
                  className="group flex items-baseline gap-2 py-1"
                >
                  <span className="truncate group-hover:text-[var(--accent)]">{a.name}</span>
                  {a.reading > 0 && <span className="text-xs text-[var(--status-reading)]">●</span>}
                  <span className="leader" />
                  <span className="shrink-0 text-sm text-[var(--ink-muted)] tabular-nums">
                    {a.read}
                    <span className="text-[var(--ink-faint)]">/{a.total}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-10 text-center text-sm text-[var(--ink-faint)] italic">
        Numbers show books read / books catalogued.
      </p>
    </div>
  );
}
