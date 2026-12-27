# Deploy

The Turso database `books` already exists (libSQL, AWS `eu-west-1` / Ireland, same group as Sally) and is seeded with the full library. What's left is Vercel.

## 1. Push to GitHub

```bash
git remote add origin https://github.com/YOUR_USER/books.git
git push -u origin main
```

A private repo is fine. `.env.local`, `.venv`, `data/` and `node_modules` are gitignored.

## 2. Import into Vercel

1. [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo. Next.js is detected; leave build settings alone.
2. Before deploying, add **Environment Variables** (Production, Preview, Development):

| Name | Value |
|---|---|
| `TURSO_DATABASE_URL` | `libsql://books-calmcarthur.aws-eu-west-1.turso.io` |
| `TURSO_AUTH_TOKEN` | from `.env.local` (or `turso db tokens create books`) |
| `BOOKS_EDIT_PIN` | your edit password |
| `GEMINI_API_KEY` | free key from aistudio.google.com/apikey — enables "Add → From a photo" |
| `OPENLIBRARY_CONTACT` | optional — your email, for Open Library's rate limit |
| `GOOGLE_BOOKS_API_KEY` | optional |

3. The function region is pinned to Dublin (`dub1`) in `vercel.json`, next to the database in Ireland — no setting needed. `vercel.json` also runs a daily `/api/health` check that keeps the database active.
4. Deploy.

## 3. Check it

- `https://YOUR-APP.vercel.app/api/health` → `{"ok":true,"books":719,"hasTurso":true,"editPinConfigured":true,...}`
- Open the site, click **The Library** ×5, unlock, and try editing a book.

## Ongoing

| When | What |
|---|---|
| Now and then | Back up: `turso db shell books .dump > books-backup-$(date +%Y%m%d).sql` (free plan only keeps 1 day of point-in-time restore), or Stats → Download CSV |
| Password leaks | Change `BOOKS_EDIT_PIN` in Vercel → Redeploy |
| Adding books | Use the site — don't re-run `db:seed --force`, it replaces everything with the spreadsheet snapshot |

## Troubleshooting

| Symptom | Fix |
|---|---|
| `/api/health` says `TURSO_DATABASE_URL is required` | Env vars missing on Vercel; add and redeploy |
| Unlock always says "Wrong password" | `BOOKS_EDIT_PIN` missing or different on Vercel |
| Pages feel slow | Check the function region is Dublin |
