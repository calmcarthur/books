// Writes every table to data/backups/YYYY-MM-DD.json (restorable by hand or with a small script).
// Usage: npm run db:backup
import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@libsql/client";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:data/books.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

const dump = {};
for (const table of ["books", "tags", "book_tags", "schema_meta"]) {
  dump[table] = (await db.execute(`SELECT * FROM ${table}`)).rows;
}
mkdirSync("data/backups", { recursive: true });
const file = `data/backups/${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(file, JSON.stringify(dump, null, 1));
console.log(`Saved ${dump.books.length} books, ${dump.tags.length} tags → ${file}`);
