// Turns the old "Classic" yes/no column into a "classic" tag. Safe to re-run (also after a fresh seed).
// Usage: npm run db:classics
import { createClient } from "@libsql/client";
import { nanoid } from "nanoid";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:data/books.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

await db.execute({ sql: "INSERT OR IGNORE INTO tags (id, name) VALUES (?, 'classic')", args: [nanoid()] });
const res = await db.execute(`INSERT OR IGNORE INTO book_tags (book_id, tag_id)
  SELECT b.id, t.id FROM books b, tags t WHERE b.is_classic = 1 AND t.name = 'classic' COLLATE NOCASE`);
const total = await db.execute(`SELECT COUNT(*) AS n FROM book_tags bt JOIN tags t ON t.id = bt.tag_id
  WHERE t.name = 'classic' COLLATE NOCASE`);
console.log(`Tagged ${res.rowsAffected} more books; ${total.rows[0].n} now carry #classic.`);
