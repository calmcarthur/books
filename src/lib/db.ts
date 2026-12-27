import { createClient, type Client, type InValue } from "@libsql/client";
import { mkdirSync } from "fs";
import path from "path";
import { nanoid } from "nanoid";
import { ADDED_COLUMNS, SCHEMA_STATEMENTS, SCHEMA_VERSION } from "./schema.mjs";
import type { Book, BookDetail, BookInput, Tag } from "./types";

let client: Client | null = null;
let initialized = false;

function isProduction(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function getDbUrl(): string {
  const turso = process.env.TURSO_DATABASE_URL?.trim();
  if (turso) {
    if (isProduction() && !turso.startsWith("libsql:")) {
      throw new Error(
        "TURSO_DATABASE_URL must be a libsql:// URL in production (file: DBs are ephemeral on Vercel).",
      );
    }
    return turso;
  }
  if (isProduction()) {
    throw new Error(
      "TURSO_DATABASE_URL is required in production. Local file DB is ephemeral on Vercel.",
    );
  }
  const dir = path.join(process.cwd(), "data");
  mkdirSync(dir, { recursive: true });
  return `file:${path.join(dir, "books.db")}`;
}

export function getDb(): Client {
  if (!client) {
    const url = getDbUrl();
    if (url.startsWith("libsql:") && !process.env.TURSO_AUTH_TOKEN) {
      throw new Error("TURSO_AUTH_TOKEN is required when using Turso.");
    }
    client = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return client;
}

export async function ensureSchema() {
  if (initialized) return;
  const db = getDb();
  try {
    await db.execute("PRAGMA foreign_keys = ON");
  } catch {
    // Turso remote may ignore PRAGMA — fine
  }
  await db.batch(SCHEMA_STATEMENTS, "write");
  for (const [table, column, type] of ADDED_COLUMNS) {
    const cols = await db.execute(`PRAGMA table_info(${table})`);
    if (!cols.rows.some((c) => c.name === column)) {
      await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
    }
  }
  await db.execute({
    sql: `INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('version', ?)`,
    args: [SCHEMA_VERSION],
  });
  initialized = true;
}

type Row = Record<string, unknown>;

const str = (v: unknown) => (v == null || v === "" ? null : String(v));
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

function mapBook(row: Row, tags: string[]): Book {
  return {
    id: String(row.id),
    title: String(row.title),
    authors: String(row.authors),
    status: String(row.status) as Book["status"],
    ownership: String(row.ownership) as Book["ownership"],
    isClassic: Boolean(Number(row.is_classic)),
    genre: str(row.genre),
    series: str(row.series),
    seriesNumber: num(row.series_number),
    yearRead: num(row.year_read),
    yearReadApprox: Boolean(Number(row.year_read_approx)),
    finishedOn: str(row.finished_on),
    rating: num(row.rating),
    notes: str(row.notes),
    coverId: num(row.cover_id),
    coverUrl: str(row.cover_url),
    olWorkKey: str(row.ol_work_key),
    isbn: str(row.isbn),
    pages: num(row.pages),
    firstPublished: num(row.first_published),
    copies: Math.max(1, Number(row.copies ?? 1) || 1),
    tags,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const LIST_COLUMNS = `id, title, authors, status, ownership, is_classic, genre, series,
  series_number, year_read, year_read_approx, finished_on, rating, notes, cover_id,
  cover_url, ol_work_key, isbn, pages, first_published, copies, created_at, updated_at`;

async function tagsByBook(bookId?: string): Promise<Map<string, string[]>> {
  const res = await getDb().execute({
    sql: `SELECT bt.book_id, t.name FROM book_tags bt JOIN tags t ON t.id = bt.tag_id
      ${bookId ? "WHERE bt.book_id = ?" : ""} ORDER BY t.name COLLATE NOCASE`,
    args: bookId ? [bookId] : [],
  });
  const map = new Map<string, string[]>();
  for (const r of res.rows) {
    const id = String(r.book_id);
    map.set(id, [...(map.get(id) ?? []), String(r.name)]);
  }
  return map;
}

/** Every book without descriptions — the whole library is small enough to ship at once. */
export async function listBooks(): Promise<Book[]> {
  await ensureSchema();
  const [res, tags] = await Promise.all([
    getDb().execute(`SELECT ${LIST_COLUMNS} FROM books ORDER BY title COLLATE NOCASE`),
    tagsByBook(),
  ]);
  return res.rows.map((r) => mapBook(r as Row, tags.get(String(r.id)) ?? []));
}

export async function getBook(id: string): Promise<BookDetail | null> {
  await ensureSchema();
  const res = await getDb().execute({ sql: `SELECT * FROM books WHERE id = ?`, args: [id] });
  const row = res.rows[0] as Row | undefined;
  if (!row) return null;
  const tags = await tagsByBook(id);
  return { ...mapBook(row, tags.get(id) ?? []), description: str(row.description) };
}

function bookArgs(input: BookInput): InValue[] {
  return [
    input.title,
    input.authors,
    input.status,
    input.ownership,
    input.isClassic ? 1 : 0,
    input.genre,
    input.series,
    input.seriesNumber,
    input.yearRead,
    input.yearReadApprox ? 1 : 0,
    input.finishedOn,
    input.rating,
    input.notes,
    input.coverId,
    input.coverUrl,
    input.olWorkKey,
    input.isbn,
    input.pages,
    input.firstPublished,
    input.description,
    input.copies,
  ];
}

async function setBookTags(bookId: string, names: string[]) {
  const db = getDb();
  await db.execute({ sql: `DELETE FROM book_tags WHERE book_id = ?`, args: [bookId] });
  for (const name of names) {
    await db.execute({
      sql: `INSERT OR IGNORE INTO tags (id, name) VALUES (?, ?)`,
      args: [nanoid(), name],
    });
    await db.execute({
      sql: `INSERT OR IGNORE INTO book_tags (book_id, tag_id)
        SELECT ?, id FROM tags WHERE name = ? COLLATE NOCASE`,
      args: [bookId, name],
    });
  }
}

export async function createBook(input: BookInput): Promise<BookDetail> {
  await ensureSchema();
  const id = nanoid();
  const now = new Date().toISOString();
  await getDb().execute({
    sql: `INSERT INTO books (title, authors, status, ownership, is_classic, genre, series,
      series_number, year_read, year_read_approx, finished_on, rating, notes, cover_id,
      cover_url, ol_work_key, isbn, pages, first_published, description, copies,
      id, enriched_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [...bookArgs(input), id, input.olWorkKey ? now : null, now, now],
  });
  await setBookTags(id, input.tags);
  return (await getBook(id))!;
}

export async function updateBook(id: string, input: BookInput): Promise<BookDetail | null> {
  await ensureSchema();
  const res = await getDb().execute({
    sql: `UPDATE books SET title = ?, authors = ?, status = ?, ownership = ?, is_classic = ?,
      genre = ?, series = ?, series_number = ?, year_read = ?, year_read_approx = ?,
      finished_on = ?, rating = ?, notes = ?, cover_id = ?, cover_url = ?, ol_work_key = ?,
      isbn = ?, pages = ?, first_published = ?, description = ?, copies = ?, updated_at = ?
      WHERE id = ?`,
    args: [...bookArgs(input), new Date().toISOString(), id],
  });
  if (!res.rowsAffected) return null;
  await setBookTags(id, input.tags);
  return getBook(id);
}

export async function deleteBook(id: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  await db.execute({ sql: `DELETE FROM book_tags WHERE book_id = ?`, args: [id] });
  const res = await db.execute({ sql: `DELETE FROM books WHERE id = ?`, args: [id] });
  return (res.rowsAffected ?? 0) > 0;
}

export async function listTags(): Promise<Tag[]> {
  await ensureSchema();
  const res = await getDb().execute(
    `SELECT t.id, t.name, COUNT(bt.book_id) AS n FROM tags t
      LEFT JOIN book_tags bt ON bt.tag_id = t.id
      GROUP BY t.id ORDER BY t.name COLLATE NOCASE`,
  );
  return res.rows.map((r) => ({ id: String(r.id), name: String(r.name), count: Number(r.n) }));
}

export async function renameTag(id: string, name: string): Promise<boolean> {
  await ensureSchema();
  const res = await getDb().execute({
    sql: `UPDATE tags SET name = ? WHERE id = ?`,
    args: [name, id],
  });
  return (res.rowsAffected ?? 0) > 0;
}

export async function deleteTag(id: string): Promise<boolean> {
  await ensureSchema();
  const db = getDb();
  await db.execute({ sql: `DELETE FROM book_tags WHERE tag_id = ?`, args: [id] });
  const res = await db.execute({ sql: `DELETE FROM tags WHERE id = ?`, args: [id] });
  return (res.rowsAffected ?? 0) > 0;
}

export async function countBooks(): Promise<number> {
  await ensureSchema();
  const res = await getDb().execute(`SELECT COUNT(*) AS n FROM books`);
  return Number(res.rows[0]?.n ?? 0);
}
