import type { Metadata } from "next";
import Link from "next/link";
import { Donut, type Slice } from "@/components/Donut";
import { ExportButton, RandomPick } from "@/components/StatsClient";
import { ChapterHeading } from "@/components/bits";
import { READING_SINCE, authorSlug, splitAuthors } from "@/lib/constants";
import { listBooks } from "@/lib/db";
import type { Book } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Stats" };

const PALETTE = ["#7a2e2e", "#2f4a3a", "#2c3e5c", "#a5793a", "#5a4670", "#3f6a6e", "#9a5a3a", "#6b7a45", "#8c6f86", "#5b5348"];

function daysSince(iso: string): number {
  return (Date.now() - new Date(`${iso}T00:00:00Z`).getTime()) / 86_400_000;
}

function genreSlices(books: Book[], max = 9): Slice[] {
  const counts = new Map<string, number>();
  for (const b of books) counts.set(b.genre ?? "Unsorted", (counts.get(b.genre ?? "Unsorted") ?? 0) + 1);
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, max);
  const rest = sorted.slice(max).reduce((s, [, n]) => s + n, 0);
  const slices = top.map(([label, value], i) => ({ label, value, color: PALETTE[i] }));
  if (rest) slices.push({ label: "Other", value: rest, color: "#b8ad9c" });
  return slices;
}

function Figure({ value, label, href }: { value: string | number; label: string; href?: string }) {
  const body = (
    <>
      <div className="font-display text-4xl tabular-nums sm:text-5xl">{value}</div>
      <div className="smallcaps mt-1 text-sm text-[var(--ink-muted)]">{label}</div>
    </>
  );
  return href ? (
    <Link href={href} className="block text-center transition-colors hover:text-[var(--accent)]">
      {body}
    </Link>
  ) : (
    <div className="text-center">{body}</div>
  );
}

export default async function StatsPage() {
  const books = await listBooks();
  const by = (s: Book["status"]) => books.filter((b) => b.status === s);
  const read = by("read");
  const want = by("want");

  const days = daysSince(READING_SINCE);
  const perWeek = read.length / (days / 7);
  const perMonth = read.length / (days / (365.25 / 12));
  const perYear = read.length / (days / 365.25);

  const currentYear = new Date().getFullYear();
  const yearRows: { label: string; count: number }[] = [];
  for (let y = currentYear; y >= 2022; y--) {
    yearRows.push({ label: String(y), count: read.filter((b) => b.yearRead === y && !b.yearReadApprox).length });
  }
  yearRows.push({
    label: "≤ 2021",
    count: read.filter((b) => b.yearRead && (b.yearReadApprox || b.yearRead <= 2021)).length,
  });
  const undated = read.filter((b) => !b.yearRead).length;
  const maxYear = Math.max(...yearRows.map((r) => r.count), 1);

  const genres = [...new Set(books.map((b) => b.genre).filter((g): g is string => Boolean(g)))].sort();
  const genreRows = genres.map((g) => ({
    genre: g,
    read: read.filter((b) => b.genre === g).length,
    want: want.filter((b) => b.genre === g).length,
  }));
  const maxGenre = Math.max(...genreRows.flatMap((r) => [r.read, r.want]), 1);

  const authorCounts = new Map<string, number>();
  for (const b of read) for (const a of splitAuthors(b.authors)) authorCounts.set(a, (authorCounts.get(a) ?? 0) + 1);
  const topAuthors = [...authorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  const rated = books.filter((b) => b.rating);
  const avgRating = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : null;

  const tagCounts = new Map<string, number>();
  for (const b of books) for (const t of b.tags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);

  const pickable = want.map((b) => ({
    id: b.id,
    title: b.title,
    authors: b.authors,
    coverId: b.coverId,
    coverUrl: b.coverUrl,
    owned: b.ownership === "owned",
  }));

  return (
    <div className="mx-auto max-w-5xl">
      <div className="text-center">
        <h1 className="font-display text-3xl">The Ledger</h1>
        <p className="mt-1 text-[var(--ink-muted)] italic">
          Kept since {new Date(READING_SINCE).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
        </p>
      </div>

      <div className="mt-10 grid grid-cols-2 gap-y-8 sm:grid-cols-4">
        <Figure value={read.length} label="Read in a lifetime" href="/?status=read" />
        <Figure value={books.filter((b) => b.ownership === "owned").length} label="In the library" href="/?own=owned" />
        <Figure value={by("reading").length} label="Reading now" href="/?status=reading" />
        <Figure value={want.length} label="Waiting to be read" href="/?status=want" />
        <Figure value={books.filter((b) => b.ownership === "want_to_buy").length} label="Wanting to buy" href="/?status=buy" />
        <Figure value={books.length} label="Catalogued" href="/" />
        <Figure value={by("dnf").length} label="Did not finish" href="/?status=dnf" />
        <Figure value={by("wont").length} label="Won't read" href="/?status=wont" />
      </div>

      <div className="fleuron mt-12 text-lg">❦</div>

      <div className="mt-8 grid grid-cols-3 gap-4 text-center">
        <div>
          <div className="font-display text-3xl tabular-nums">{perWeek.toFixed(2)}</div>
          <div className="smallcaps text-sm text-[var(--ink-muted)]">per week</div>
        </div>
        <div>
          <div className="font-display text-3xl tabular-nums">{perMonth.toFixed(2)}</div>
          <div className="smallcaps text-sm text-[var(--ink-muted)]">per month</div>
        </div>
        <div>
          <div className="font-display text-3xl tabular-nums">{perYear.toFixed(1)}</div>
          <div className="smallcaps text-sm text-[var(--ink-muted)]">per year</div>
        </div>
      </div>
      {avgRating != null && (
        <p className="mt-4 text-center text-[var(--ink-muted)] italic">
          Average rating {avgRating.toFixed(1)} ★ across {rated.length} rated books
        </p>
      )}

      <RandomPick books={pickable} />

      <ChapterHeading index={1} title="Books read by year" />
      <div className="grid gap-2">
        {yearRows.map((r) => (
          <Link
            key={r.label}
            href={`/?status=read`}
            className="grid grid-cols-[4.5rem_1fr_2.5rem] items-center gap-3"
          >
            <span className="text-right text-[var(--ink-muted)] tabular-nums">{r.label}</span>
            <span className="h-4 rounded-sm bg-[var(--paper-sunk)]">
              <span
                className="block h-full rounded-sm bg-[var(--accent)]/80"
                style={{ width: `${(r.count / maxYear) * 100}%` }}
              />
            </span>
            <span className="tabular-nums">{r.count}</span>
          </Link>
        ))}
      </div>
      {undated > 0 && (
        <p className="mt-2 text-sm text-[var(--ink-faint)] italic">{undated} read without a year recorded.</p>
      )}

      <ChapterHeading index={2} title="By genre" />
      <div className="grid gap-10 sm:grid-cols-2">
        <Donut title="Books read" slices={genreSlices(read)} />
        <Donut title="Reading list" slices={genreSlices(want)} />
      </div>

      <div className="mt-10 overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="smallcaps border-b border-[var(--rule-strong)] text-sm text-[var(--ink-muted)]">
              <th className="py-2 font-normal">Genre</th>
              <th className="py-2 font-normal">Read</th>
              <th className="py-2 font-normal">Reading list</th>
            </tr>
          </thead>
          <tbody>
            {genreRows.map((r) => (
              <tr key={r.genre} className="border-b border-[var(--rule)]/70">
                <td className="py-1.5 pr-4">
                  <Link href={`/?genre=${encodeURIComponent(r.genre)}`} className="hover:text-[var(--accent)]">
                    {r.genre}
                  </Link>
                </td>
                <td className="w-[35%] py-1.5 pr-4">
                  <Bar value={r.read} max={maxGenre} color="var(--status-read)" />
                </td>
                <td className="w-[35%] py-1.5">
                  <Bar value={r.want} max={maxGenre} color="var(--status-want)" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ChapterHeading index={3} title="Most-read authors" />
      <ol className="columns-1 gap-10 sm:columns-2">
        {topAuthors.map(([name, n], i) => (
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

      {tagCounts.size > 0 && (
        <>
          <ChapterHeading index={4} title="Tags" />
          <div className="flex flex-wrap gap-2">
            {[...tagCounts.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([t, n]) => (
                <Link key={t} href={`/?tag=${encodeURIComponent(t)}`} className="chip hover:border-[var(--accent)]">
                  #{t} <span className="text-[var(--ink-faint)]">{n}</span>
                </Link>
              ))}
          </div>
        </>
      )}

      <ExportButton />
    </div>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2.5 flex-1 rounded-sm bg-[var(--paper-sunk)]">
        <span
          className="block h-full rounded-sm"
          style={{ width: `${(value / max) * 100}%`, background: color, opacity: 0.75 }}
        />
      </span>
      <span className="w-8 text-right text-sm tabular-nums">{value}</span>
    </span>
  );
}
