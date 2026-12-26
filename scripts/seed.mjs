/**
 * Load seed/books.json (from `npm run snapshot`) into the database the env points at.
 * Usage: npm run db:seed [-- --force]   (--force wipes existing books and tags first)
 */
import { createClient } from "@libsql/client";
import { mkdirSync, readFileSync } from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { SCHEMA_STATEMENTS, SCHEMA_VERSION } from "../src/lib/schema.mjs";

const root = path.resolve(import.meta.dirname, "..");
const force = process.argv.includes("--force");

function dbConfig() {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) return { url, authToken: process.env.TURSO_AUTH_TOKEN };
  mkdirSync(path.join(root, "data"), { recursive: true });
  return { url: `file:${path.join(root, "data", "books.db")}` };
}

const config = dbConfig();
const db = createClient(config);
console.log(`Seeding ${config.url.replace(/^(libsql:\/\/[^.]+).*/, "$1…")}`);

await db.batch(SCHEMA_STATEMENTS, "write");
await db.execute({
  sql: `INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('version', ?)`,
  args: [SCHEMA_VERSION],
});

const existing = Number((await db.execute("SELECT COUNT(*) AS n FROM books")).rows[0].n);
if (existing > 0 && !force) {
  console.error(`Database already has ${existing} books. Re-run with --force to replace them.`);
  process.exit(1);
}
if (existing > 0) {
  await db.batch(["DELETE FROM book_tags", "DELETE FROM tags", "DELETE FROM books"], "write");
  console.log(`Removed ${existing} existing books.`);
}

const books = JSON.parse(readFileSync(path.join(root, "seed", "books.json"), "utf8"));
const now = new Date().toISOString();
const statements = books.map((b) => ({
  sql: `INSERT INTO books (id, title, authors, status, ownership, is_classic, genre, series,
    series_number, year_read, year_read_approx, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [
    nanoid(),
    b.title,
    b.authors,
    b.status,
    b.ownership,
    b.isClassic ? 1 : 0,
    b.genre,
    b.series,
    b.seriesNumber,
    b.yearRead,
    b.yearReadApprox ? 1 : 0,
    now,
    now,
  ],
}));

for (let i = 0; i < statements.length; i += 100) {
  await db.batch(statements.slice(i, i + 100), "write");
}

const counts = await db.execute(
  "SELECT status, COUNT(*) AS n FROM books GROUP BY status ORDER BY status",
);
console.log(`Inserted ${books.length} books.`);
console.log(Object.fromEntries(counts.rows.map((r) => [r.status, Number(r.n)])));
