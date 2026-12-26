import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BookCover } from "@/components/BookCover";
import { ChapterHeading, Stars, StatusMark } from "@/components/bits";
import { splitAuthors } from "@/lib/constants";
import { listBooks } from "@/lib/db";
import type { Book } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/authors/[name]">): Promise<Metadata> {
  const { name } = await props.params;
  return { title: decodeURIComponent(name) };
}

export default async function AuthorPage(props: PageProps<"/authors/[name]">) {
  const name = decodeURIComponent((await props.params).name);
  const books = (await listBooks()).filter((b) => splitAuthors(b.authors).includes(name));
  if (books.length === 0) notFound();

  const series = new Map<string, Book[]>();
  const standalone: Book[] = [];
  for (const b of books) {
    if (b.series) series.set(b.series, [...(series.get(b.series) ?? []), b]);
    else standalone.push(b);
  }
  const sections: { title: string; books: Book[] }[] = [
    ...[...series.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([title, list]) => ({
        title,
        books: list.sort((a, b) => (a.seriesNumber ?? 0) - (b.seriesNumber ?? 0)),
      })),
    ...(standalone.length
      ? [{ title: series.size ? "Other works" : "Works", books: standalone.sort((a, b) => a.title.localeCompare(b.title)) }]
      : []),
  ];

  const read = books.filter((b) => b.status === "read").length;
  const rated = books.filter((b) => b.rating);
  const avg = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : null;

  return (
    <div className="rise">
      <Link href="/authors" className="smallcaps text-sm text-[var(--ink-muted)] hover:text-[var(--ink)]">
        ← Authors
      </Link>
      <div className="mt-4 text-center">
        <h1 className="font-display text-4xl sm:text-5xl">{name}</h1>
        <p className="mt-2 text-[var(--ink-muted)] italic">
          {read} of {books.length} read
          {avg != null && <> · averaging {avg.toFixed(1)} ★</>}
        </p>
      </div>

      {sections.map((s) => (
        <section key={s.title}>
          <ChapterHeading title={s.title} count={s.books.length} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-7 sm:grid-cols-4 md:grid-cols-6">
            {s.books.map((b) => (
              <Link key={b.id} href={`/book/${b.id}`} className="group block">
                <BookCover book={b} className="transition-transform group-hover:-translate-y-1" />
                <p className="font-display mt-2 line-clamp-2 leading-tight">
                  {b.seriesNumber != null && <span className="text-[var(--ink-faint)]">{b.seriesNumber}. </span>}
                  {b.title}
                </p>
                <div className="flex items-center gap-2 text-xs">
                  <StatusMark status={b.status} />
                  <Stars value={b.rating} size="text-[0.7rem]" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
