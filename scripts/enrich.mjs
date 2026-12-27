/**
 * Fill in covers, ISBN, pages, first-published year and descriptions from Open Library.
 * Resumable: only touches books with no enriched_at.
 * Usage: npm run db:enrich [-- --retry-misses] [-- --limit 50]
 */
import { createClient } from "@libsql/client";
import { mkdirSync, writeFileSync } from "fs";
import path from "path";
import {
  fetchDescription,
  matchScore,
  searchableTitle,
  searchOpenLibrary,
} from "../src/lib/openlibrary.mjs";

const root = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const retryMisses = args.includes("--retry-misses");
const limitIdx = args.indexOf("--limit");
const limit = limitIdx >= 0 ? Number(args[limitIdx + 1]) : Infinity;

const url = process.env.TURSO_DATABASE_URL?.trim() || `file:${path.join(root, "data", "books.db")}`;
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

const GAP_MS = 400;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;
async function throttled(fn) {
  const wait = lastCall + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  return fn();
}

const where = retryMisses
  ? "enriched_at IS NULL OR ol_work_key IS NULL"
  : "enriched_at IS NULL";
const { rows } = await db.execute(
  `SELECT id, title, authors FROM books WHERE ${where} ORDER BY title COLLATE NOCASE`,
);
const todo = rows.slice(0, limit);
console.log(`Enriching ${todo.length} books (${url.replace(/^(libsql:\/\/[^.]+).*/, "$1…")})`);

const weak = [];
const misses = [];
let matched = 0;

for (const [i, row] of todo.entries()) {
  const title = searchableTitle(String(row.title));
  const authors = String(row.authors);
  const firstAuthor = authors.split(",")[0].trim();
  try {
    let results = await throttled(() =>
      searchOpenLibrary({ title, author: firstAuthor, limit: 5 }),
    );
    const shortTitle = title.split(":")[0].trim();
    if (!results.length && shortTitle !== title) {
      results = await throttled(() =>
        searchOpenLibrary({ title: shortTitle, author: firstAuthor, limit: 5 }),
      );
    }
    if (!results.length) {
      results = await throttled(() =>
        searchOpenLibrary({ q: `${shortTitle} ${firstAuthor}`, limit: 5 }),
      );
    }
    const best = results
      .map((r) => ({ r, score: matchScore(r, title, authors) }))
      .sort((a, b) => b.score - a.score)[0];

    const now = new Date().toISOString();
    if (!best || best.score < 0.45) {
      misses.push({ title, authors, closest: best?.r.title ?? null });
      await db.execute({ sql: `UPDATE books SET enriched_at = ? WHERE id = ?`, args: [now, row.id] });
    } else {
      const r = best.r;
      if (best.score < 0.75) weak.push({ title, authors, matched: `${r.title} — ${r.authors}` });
      const description = r.olWorkKey
        ? await throttled(() => fetchDescription(r.olWorkKey)).catch(() => null)
        : null;
      await db.execute({
        sql: `UPDATE books SET cover_id = COALESCE(cover_id, ?), ol_work_key = ?, isbn = COALESCE(isbn, ?),
          pages = COALESCE(pages, ?), first_published = COALESCE(first_published, ?),
          description = COALESCE(description, ?), enriched_at = ? WHERE id = ?`,
        args: [r.coverId, r.olWorkKey, r.isbn, r.pages, r.firstPublished, description, now, row.id],
      });
      matched++;
    }
  } catch (err) {
    console.warn(`  ! ${title}: ${err.message}`);
  }
  if ((i + 1) % 25 === 0 || i === todo.length - 1) {
    console.log(`  ${i + 1}/${todo.length}  matched ${matched}, weak ${weak.length}, missed ${misses.length}`);
  }
}

mkdirSync(path.join(root, "data"), { recursive: true });
const reportPath = path.join(root, "data", "enrich-report.json");
writeFileSync(reportPath, JSON.stringify({ weak, misses }, null, 2));
console.log(`Done. Matched ${matched}/${todo.length}. Report: ${reportPath}`);
