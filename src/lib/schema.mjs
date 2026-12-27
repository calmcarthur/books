/** Shared by src/lib/db.ts and scripts/*.mjs so both create identical tables. */
export const SCHEMA_VERSION = "3";

export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    authors TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('reading','want','read','dnf','wont')),
    ownership TEXT NOT NULL CHECK (ownership IN ('owned','want_to_buy','not_owned')),
    is_classic INTEGER NOT NULL DEFAULT 0, -- legacy; "classic" is a tag now
    genre TEXT,
    series TEXT,
    series_number REAL,
    year_read INTEGER,
    year_read_approx INTEGER NOT NULL DEFAULT 0,
    finished_on TEXT,
    rating REAL CHECK (rating BETWEEN 0.5 AND 5),
    notes TEXT,
    cover_id INTEGER,
    cover_url TEXT,
    ol_work_key TEXT,
    isbn TEXT,
    pages INTEGER,
    first_published INTEGER,
    description TEXT,
    enriched_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    copies INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE COLLATE NOCASE
  )`,
  `CREATE TABLE IF NOT EXISTS book_tags (
    book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    PRIMARY KEY (book_id, tag_id)
  )`,
  `CREATE TABLE IF NOT EXISTS schema_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_books_status ON books(status)`,
  `CREATE INDEX IF NOT EXISTS idx_book_tags_tag ON book_tags(tag_id)`,
];

/** Columns added after the first release, applied to existing databases on startup. */
export const ADDED_COLUMNS = [["books", "copies", "INTEGER NOT NULL DEFAULT 1"]];
