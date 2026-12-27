# Cal’s Library

A public catalogue of every book read, owned, and waiting on the shelf — the web version of `books.xlsx`.

Next.js 16 (App Router) · Tailwind 4 · Turso (libSQL) · Vercel. Built the same way as `../sally`.

## Run locally

```bash
npm install
npm run dev            # http://localhost:3000
```

With `TURSO_*` set in `.env.local`, local dev reads and writes the real Turso database. Without them it uses `data/books.db` (a local SQLite file, gitignored).

## Editing

Everything is public to read. To edit, **click the "Cal’s Library" title five times** and enter the password (`BOOKS_EDIT_PIN`; defaults to `books` locally when unset). The password is checked server-side on every write via the `x-edit-pin` header — same model as Sally. "exit" under the nav locks it again.

In edit mode:

- **+ Add a book** (bottom right) — search Open Library by title/author to fill in cover, ISBN, pages, year and description, or type details by hand.
- **Book page → Edit / Remove**, including *Choose another cover* (other editions' covers).
- **List view** — change status inline. **Now reading** — "Finished it ✓" marks a book read with today's date.
- **Stats → Download the library as CSV.**

Marking a book *Read* fills in today's date and year automatically (both editable).

## Data

| Spreadsheet | Site |
|---|---|
| Read? Yes / Want to Read / Reading / Yet to Finish / Zero | Read / To read / Reading / DNF / Won't read |
| Own? Yes / Want to Buy / No | Owned / Want to buy / Not owned |
| Classic?, Related, #, Genre | Classic, Series, Series #, Genre |
| Year Read (`<= 2021`) | Year read (+ "or earlier" flag) |

New fields: finished date, rating (1–5), notes, tags, and Open Library details (cover, ISBN, pages, first published, description).

## Scripts

| Command | What it does |
|---|---|
| `npm run snapshot [-- path.xlsx]` | Reads the spreadsheet (Python, in `.venv` with `openpyxl`) into `seed/books.json` |
| `npm run db:seed [-- --force]` | Loads `seed/books.json` into the database in `.env.local`. `--force` replaces everything — **this wipes edits made on the site** |
| `npm run db:enrich [-- --retry-misses]` | Fetches covers/descriptions from Open Library for books that haven't been looked up; writes `data/enrich-report.json` listing weak matches and misses |

Set up the Python venv once with `python3 -m venv .venv && .venv/bin/pip install openpyxl`.

Open Library is free with no key. Set `OPENLIBRARY_CONTACT=you@example.com` to identify the app (higher rate limit). Optionally set `GOOGLE_BOOKS_API_KEY` to add Google Books results to the add-book search.

See [DEPLOY.md](DEPLOY.md) to put it on Vercel.
