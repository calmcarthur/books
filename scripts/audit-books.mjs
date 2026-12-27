// Asks the LLM to double-check every book's genre and #classic tag, and writes its suggestions to
// data/audit/YYYY-MM-DD.json for review. Nothing changes until you re-run with --apply.
//
// Usage:
//   npm run db:audit                     → write suggestions
//   npm run db:audit -- --apply          → apply the high-confidence ones from today's file
//   npm run db:audit -- --apply --all    → apply medium-confidence ones too
//   npm run db:audit -- --apply --file=data/audit/2027-01-02.json
// Each applied change records the old value in the file, so it can be undone by hand.
// To reject a suggestion, add "skip": true to it (or delete it); to adjust one, edit its "to".
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { nanoid } from "nanoid";
import { askJson, llmProvider } from "../src/lib/llm.ts";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const includeMedium = args.includes("--all");
const file = args.find((a) => a.startsWith("--file="))?.slice(7) ?? `data/audit/${new Date().toISOString().slice(0, 10)}.json`;
const BATCH = 12;
// Judging genres needs more care than reading spines; a full flash model is worth the extra seconds here.
process.env.GEMINI_MODEL ||= "gemini-3.5-flash";

const db = createClient({
  url: process.env.TURSO_DATABASE_URL || "file:data/books.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

async function loadBooks() {
  const res = await db.execute(`SELECT b.id, b.title, b.authors, b.genre, b.is_classic,
      EXISTS (SELECT 1 FROM book_tags bt JOIN tags t ON t.id = bt.tag_id
              WHERE bt.book_id = b.id AND t.name = 'classic' COLLATE NOCASE) AS tagged
    FROM books b ORDER BY b.authors, b.title`);
  return res.rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    authors: String(r.authors),
    genre: r.genre == null ? null : String(r.genre),
    classic: Boolean(Number(r.tagged)) || Boolean(Number(r.is_classic)),
  }));
}

function prompt(batch, genres) {
  return `You are checking a personal library catalogue for mistakes. Each book has a genre and a "classic" flag.

The owner's genres (keep using these): ${JSON.stringify(genres)}
- "Juvenile Fiction" is for children's books (roughly ages 8–12); "Young Adult Fiction" for teens.
- "Literary Fiction" is serious contemporary/modern literary novels; "Fiction" is general or popular fiction.
- Narrow genres like "Bildungsroman", "Modernism", "Greek", "Gothic" or "Treatise" are the owner's deliberate choices — only move a book out of one if it plainly doesn't belong there.
- "Classic" is not a genre: a book filed under "Classic" should get a real genre (and classic = true).

"classic" = widely regarded as a classic: canonical literature, or a foundational work of its field or genre that is still read decades later. Recent bestsellers and popular hits are not classics.

Report every book whose genre is wrong for it, or whose classic flag most well-read people would disagree with
(including well-known classics marked "no"). Leave genuinely debatable cases alone.

Books (id | title | author | genre | classic):
${batch.map((b) => `${b.id} | ${b.title} | ${b.authors} | ${b.genre ?? "—"} | ${b.classic ? "yes" : "no"}`).join("\n")}

Respond with JSON only:
{"changes": [{"id": "...", "genre": "New Genre" (omit if unchanged), "classic": true/false (omit if unchanged), "confidence": "high" | "medium", "reason": "a few words"}]}`;
}

async function suggest() {
  if (!llmProvider()) throw new Error("Set GEMINI_API_KEY (or another LLM key) in .env.local first.");
  const all = await loadBooks();
  const byId = new Map(all.map((b) => [b.id, b]));
  const genres = [...new Set(all.map((b) => b.genre).filter((g) => g && g !== "Classic"))].sort();
  // Re-running resumes: books already checked in this file are skipped.
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { createdAt: new Date().toISOString(), changes: [], checked: [] };
  saved.checked ??= saved.changes.map((c) => c.id);
  const checked = new Set(saved.checked);
  const changes = saved.changes;
  const books = all.filter((b) => !checked.has(b.id));
  const save = () => {
    mkdirSync("data/audit", { recursive: true });
    writeFileSync(file, JSON.stringify({ ...saved, changes, checked: [...checked] }, null, 1));
  };
  if (!books.length) console.log("Every book has been checked already.");
  for (let i = 0; i < books.length; i += BATCH) {
    const batch = books.slice(i, i + BATCH);
    process.stdout.write(`Checking ${i + 1}–${i + batch.length} of ${books.length}… `);
    let out = null;
    for (let attempt = 0; attempt < 3 && !out; attempt++) {
      try {
        out = await askJson(prompt(batch, genres));
      } catch (err) {
        if (attempt === 2) console.log(`skipped (${err.message.slice(0, 80)})`);
        else await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
      }
    }
    if (!out) continue;
    let found = 0;
    for (const c of (Array.isArray(out) ? out : out.changes) ?? []) {
      const book = byId.get(String(c.id));
      if (!book) continue;
      const genre = typeof c.genre === "string" && c.genre.trim() && c.genre.trim() !== book.genre ? c.genre.trim() : undefined;
      const classic = typeof c.classic === "boolean" && c.classic !== book.classic ? c.classic : undefined;
      if (genre === undefined && classic === undefined) continue;
      found++;
      changes.push({
        id: book.id,
        title: book.title,
        authors: book.authors,
        ...(genre !== undefined && { genre: { from: book.genre, to: genre } }),
        ...(classic !== undefined && { classic: { from: book.classic, to: classic } }),
        confidence: c.confidence === "high" ? "high" : "medium",
        reason: String(c.reason ?? "").slice(0, 200),
      });
    }
    for (const b of batch) checked.add(b.id);
    save();
    console.log(`${found} suggestions`);
  }
  save();
  const left = all.length - checked.size;
  if (left) console.log(`\n${left} books couldn't be checked this time — run again to retry just those.`);
  const high = changes.filter((c) => c.confidence === "high").length;
  console.log(`\n${changes.length} suggestions (${high} high confidence) → ${file}`);
  console.log("Review it, delete any you disagree with, then run: npm run db:audit -- --apply");
}

async function setClassic(bookId, on) {
  if (on) {
    await db.execute({ sql: "INSERT OR IGNORE INTO tags (id, name) VALUES (?, 'classic')", args: [nanoid()] });
    await db.execute({
      sql: `INSERT OR IGNORE INTO book_tags (book_id, tag_id) SELECT ?, id FROM tags WHERE name = 'classic' COLLATE NOCASE`,
      args: [bookId],
    });
  } else {
    await db.execute({
      sql: `DELETE FROM book_tags WHERE book_id = ? AND tag_id IN (SELECT id FROM tags WHERE name = 'classic' COLLATE NOCASE)`,
      args: [bookId],
    });
  }
  // Older deployments still read the legacy column.
  await db.execute({ sql: "UPDATE books SET is_classic = ? WHERE id = ?", args: [on ? 1 : 0, bookId] });
}

async function applyFile() {
  if (!existsSync(file)) throw new Error(`No suggestions file at ${file} — run without --apply first.`);
  const data = JSON.parse(readFileSync(file, "utf8"));
  const now = new Date().toISOString();
  let applied = 0;
  for (const c of data.changes) {
    if (c.appliedAt || c.skip || (c.confidence !== "high" && !includeMedium)) continue;
    if (c.genre) {
      await db.execute({ sql: "UPDATE books SET genre = ?, updated_at = ? WHERE id = ?", args: [c.genre.to, now, c.id] });
    }
    if (c.classic) await setClassic(c.id, c.classic.to);
    c.appliedAt = now;
    applied++;
    const what = [c.genre && `${c.genre.from ?? "—"} → ${c.genre.to}`, c.classic && (c.classic.to ? "+classic" : "−classic")].filter(Boolean);
    console.log(`  ${c.title}: ${what.join(", ")}`);
  }
  writeFileSync(file, JSON.stringify(data, null, 1));
  console.log(`\nApplied ${applied} changes (recorded in ${file}).`);
}

await (apply ? applyFile() : suggest());
