// Second pass for books that matched a work without a usable cover: pick the
// best-scoring search result that does have one.
// Usage: npm run db:covers
import { createClient } from "@libsql/client";
import { matchScore, searchableTitle, searchOpenLibrary } from "../src/lib/openlibrary.mjs";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:data/books.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { rows } = await db.execute(
  "SELECT id, title, authors FROM books WHERE cover_id IS NULL AND cover_url IS NULL",
);
console.log(`${rows.length} books without covers`);

let fixed = 0;
for (const row of rows) {
  const title = searchableTitle(String(row.title));
  const author = String(row.authors).split(",")[0].trim();
  const seen = new Map();
  for (const params of [
    { title, author, limit: 20 },
    { q: `${title.split(":")[0]} ${author}`, limit: 20 },
  ]) {
    try {
      for (const r of await searchOpenLibrary(params)) if (!seen.has(r.olWorkKey)) seen.set(r.olWorkKey, r);
    } catch (err) {
      console.log(`  ! ${row.title}: ${err.message}`);
    }
    await sleep(400);
  }
  const best = [...seen.values()]
    .filter((r) => r.coverId)
    .map((r) => ({ r, score: matchScore(r, String(row.title), String(row.authors)) }))
    .sort((a, b) => b.score - a.score)[0];
  if (best && best.score >= 0.75) {
    await db.execute({ sql: "UPDATE books SET cover_id = ? WHERE id = ?", args: [best.r.coverId, row.id] });
    fixed++;
    console.log(`  ✓ ${row.title}  ←  ${best.r.title} (${best.score.toFixed(2)})`);
  } else {
    console.log(`  · ${row.title}${best ? `  (closest: ${best.r.title}, ${best.score.toFixed(2)})` : ""}`);
  }
}
console.log(`Added ${fixed} covers.`);
