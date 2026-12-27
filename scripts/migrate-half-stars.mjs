// One-off: rebuild `books` so ratings can be 0.5–5 in half steps (schema v1 → v2).
// Usage: node --env-file=.env.local scripts/migrate-half-stars.mjs
import { createClient } from "@libsql/client";
import { SCHEMA_STATEMENTS } from "../src/lib/schema.mjs";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:data/books.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const version = (await db.execute("SELECT value FROM schema_meta WHERE key = 'version'")).rows[0]?.value;
if (version !== "1") {
  console.log("Already past schema v1.");
  process.exit(0);
}

const count = async (sql) => Number((await db.execute(sql)).rows[0].n);
const before = { books: await count("SELECT COUNT(*) n FROM books"), links: await count("SELECT COUNT(*) n FROM book_tags") };

const createNew = SCHEMA_STATEMENTS[0].replace("CREATE TABLE IF NOT EXISTS books", "CREATE TABLE books_new");
await db.batch(
  [
    "DROP TABLE IF EXISTS book_tags_backup",
    "CREATE TABLE book_tags_backup AS SELECT * FROM book_tags",
    createNew,
    "INSERT INTO books_new SELECT * FROM books",
    "DROP TABLE books",
    "ALTER TABLE books_new RENAME TO books",
    "DELETE FROM book_tags",
    "INSERT INTO book_tags SELECT * FROM book_tags_backup",
    "DROP TABLE book_tags_backup",
    "CREATE INDEX IF NOT EXISTS idx_books_status ON books(status)",
    "INSERT OR REPLACE INTO schema_meta (key, value) VALUES ('version', '2')",
  ],
  "write",
);

const after = { books: await count("SELECT COUNT(*) n FROM books"), links: await count("SELECT COUNT(*) n FROM book_tags") };
console.log({ before, after });
if (before.books !== after.books || before.links !== after.links) {
  console.error("Counts differ — restore from data/backup-before-half-stars.sql");
  process.exit(1);
}
