"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { OWNERSHIP_LABEL, OWNERSHIP_ORDER, STATUS_LABEL, STATUS_ORDER, titleKey } from "@/lib/constants";
import type { BookDetail, Ownership, ScanCandidate, Status } from "@/lib/types";
import { BookCover } from "./BookCover";
import { CoverPicker } from "./CoverPicker";

type Row = {
  key: string;
  selected: boolean;
  title: string;
  authors: string;
  genre: string;
  series: string | null;
  seriesNumber: number | null;
  isClassic: boolean;
  coverId: number | null;
  coverUrl: string | null;
  olWorkKey: string | null;
  isbn: string | null;
  pages: number | null;
  firstPublished: number | null;
  matched: boolean;
  existingId: string | null;
  copies: number;
  state: "idle" | "saving" | "added" | "error";
  error?: string;
  bookId?: string;
};

const MAX_EDGE = 2000;

async function toJpegDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

function toRow(c: ScanCandidate, owned: Map<string, string>): Row {
  const existingId = c.existingId ?? owned.get(titleKey(c.guess.title)) ?? null;
  return {
    key: crypto.randomUUID(),
    selected: !existingId,
    title: c.guess.title,
    authors: c.guess.authors || c.match?.authors || "",
    genre: c.guess.genre ?? "",
    series: c.guess.series,
    seriesNumber: c.guess.seriesNumber,
    isClassic: c.guess.isClassic,
    coverId: c.match?.coverId ?? null,
    coverUrl: c.match?.coverUrl ?? null,
    olWorkKey: c.match?.olWorkKey ?? null,
    isbn: c.match?.isbn ?? null,
    pages: c.match?.pages ?? null,
    firstPublished: c.match?.firstPublished ?? null,
    matched: Boolean(c.match),
    existingId,
    copies: 1,
    state: "idle",
  };
}

/** One row per title; repeats within a single photo are extra copies of the same book. */
function mergeCopies(rows: Row[]): Row[] {
  const byTitle = new Map<string, Row>();
  for (const r of rows) {
    const prev = byTitle.get(titleKey(r.title));
    if (prev) prev.copies += 1;
    else byTitle.set(titleKey(r.title), r);
  }
  return [...byTitle.values()];
}

const plural = (n: number) => (n === 1 ? "copy" : "copies");

type Props = { genres: string[]; owned: Map<string, string>; enabled: boolean };

export function PhotoScan({ genres, owned, enabled }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [scanning, setScanning] = useState<{ done: number; total: number } | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("want");
  const [ownership, setOwnership] = useState<Ownership>("owned");
  const [saving, setSaving] = useState(false);
  const [coverFor, setCoverFor] = useState<Row | null>(null);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setScanError(null);
    setScanning({ done: 0, total: files.length });
    for (const [i, file] of files.entries()) {
      try {
        const image = await toJpegDataUrl(file);
        const { candidates } = await apiFetch<{ candidates: ScanCandidate[] }>("/api/scan", {
          method: "POST",
          body: JSON.stringify({ image }),
        });
        setRows((rs) => {
          const seen = new Set(rs.map((r) => titleKey(r.title)));
          const fresh = mergeCopies(candidates.map((c) => toRow(c, owned))).filter((r) => !seen.has(titleKey(r.title)));
          return [...rs, ...fresh];
        });
        if (!candidates.length) setScanError("Couldn’t make out any books in that photo — try closer, with less glare.");
      } catch (err) {
        setScanError(err instanceof Error ? err.message : "Could not read the photo.");
      }
      setScanning({ done: i + 1, total: files.length });
    }
    setScanning(null);
  }

  const toAdd = rows.filter((r) => r.selected && r.state !== "added");

  async function addAll() {
    setSaving(true);
    for (const r of toAdd) {
      update(r.key, { state: "saving", error: undefined });
      try {
        if (r.existingId) {
          if (ownership !== "owned") throw new Error("Already on the shelf");
          const { book: current } = await apiFetch<{ book: BookDetail }>(`/api/books/${r.existingId}`);
          const patch =
            current.ownership === "owned" ? { copies: Math.min(99, current.copies + r.copies) } : { ownership: "owned", copies: r.copies };
          await apiFetch(`/api/books/${r.existingId}`, { method: "PATCH", body: JSON.stringify(patch) });
          update(r.key, { state: "added", selected: false, bookId: r.existingId });
          continue;
        }
        const { book } = await apiFetch<{ book: BookDetail }>("/api/books", {
          method: "POST",
          body: JSON.stringify({
            title: r.title,
            authors: r.authors || "Unknown",
            status,
            ownership,
            genre: r.genre || null,
            series: r.series,
            seriesNumber: r.seriesNumber,
            isClassic: r.isClassic,
            coverId: r.coverId,
            coverUrl: r.coverUrl,
            olWorkKey: r.olWorkKey,
            isbn: r.isbn,
            pages: r.pages,
            firstPublished: r.firstPublished,
            copies: ownership === "owned" ? r.copies : 1,
            tags: [],
          }),
        });
        update(r.key, { state: "added", selected: false, bookId: book.id });
      } catch (err) {
        update(r.key, { state: "error", error: err instanceof Error ? err.message : "Failed" });
      }
    }
    setSaving(false);
    router.refresh();
  }

  if (!enabled) {
    return (
      <div className="paper-card mt-8 p-6 text-[var(--ink-muted)]">
        <h2 className="font-display text-2xl text-[var(--ink)]">Photo scanning isn’t switched on yet</h2>
        <p className="mt-2">
          It reads spines and covers with Google’s Gemini, which has a free tier — no credit card needed.
        </p>
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>
            Get a key at{" "}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="link">
              aistudio.google.com/apikey
            </a>
            .
          </li>
          <li>
            Add <code className="rounded bg-[var(--paper-sunk)] px-1">GEMINI_API_KEY=…</code> to <code className="rounded bg-[var(--paper-sunk)] px-1">.env.local</code> (and to Vercel’s environment variables).
          </li>
          <li>Restart the server.</li>
        </ol>
      </div>
    );
  }

  return (
    <div className="mt-6">
      <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onFiles} />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={Boolean(scanning)}
        className="flex w-full flex-col items-center justify-center rounded-md border-2 border-dashed border-[var(--rule-strong)] px-6 py-10 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--paper-raised)]"
      >
        <span className="font-display text-2xl">
          {scanning ? `Reading photo ${Math.min(scanning.done + 1, scanning.total)} of ${scanning.total}…` : rows.length ? "Add another photo" : "Take or choose a photo"}
        </span>
        <span className="mt-1 text-[var(--ink-muted)] italic">
          {scanning ? "Squinting at the spines — this takes a few seconds." : "Spines on a shelf, a stack from the side, or covers. Several at once is fine."}
        </span>
      </button>
      {scanError && <p className="mt-3 text-[var(--danger)]">{scanError}</p>}

      {rows.length > 0 && (
        <>
          <div className="mt-6 grid gap-3 rounded-md border border-[var(--rule)] p-3 sm:grid-cols-2">
            <div>
              <span className="label">Add them as</span>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_ORDER.map((s) => (
                  <button key={s} type="button" className="chip" data-active={status === s} onClick={() => setStatus(s)}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Shelf</span>
              <div className="flex flex-wrap gap-1.5">
                {OWNERSHIP_ORDER.map((o) => (
                  <button key={o} type="button" className="chip" data-active={ownership === o} onClick={() => setOwnership(o)}>
                    {OWNERSHIP_LABEL[o]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <datalist id="scan-genres">
            {genres.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>

          <ul className="mt-4 divide-y divide-[var(--rule)]/70">
            {rows.map((r) => (
              <li key={r.key} className={`flex gap-3 py-3 ${r.selected || r.state === "added" ? "" : "opacity-55"}`}>
                <input
                  type="checkbox"
                  className="mt-2 h-4 w-4 shrink-0"
                  checked={r.selected}
                  disabled={r.state === "added" || saving}
                  onChange={(e) => update(r.key, { selected: e.target.checked })}
                  aria-label={`Include ${r.title}`}
                />
                <div className="w-14 shrink-0">
                  <BookCover book={r} size="S" />
                  {r.state !== "added" && (
                    <button type="button" onClick={() => setCoverFor(r)} className="link mt-1 block w-full text-center text-[0.7rem] text-[var(--ink-muted)]">
                      cover
                    </button>
                  )}
                </div>
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <input
                    className="font-display w-full border-b border-transparent bg-transparent text-xl outline-none focus:border-[var(--rule-strong)]"
                    value={r.title}
                    onChange={(e) => update(r.key, { title: e.target.value })}
                    disabled={r.state === "added"}
                    aria-label="Title"
                  />
                  <input
                    className="w-full border-b border-transparent bg-transparent text-[var(--ink-muted)] italic outline-none focus:border-[var(--rule-strong)]"
                    value={r.authors}
                    placeholder="Author"
                    onChange={(e) => update(r.key, { authors: e.target.value })}
                    disabled={r.state === "added"}
                    aria-label="Author"
                  />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    <input
                      list="scan-genres"
                      className="w-44 border-b border-[var(--rule)] bg-transparent outline-none focus:border-[var(--rule-strong)]"
                      value={r.genre}
                      placeholder="Genre"
                      onChange={(e) => update(r.key, { genre: e.target.value })}
                      disabled={r.state === "added"}
                      aria-label="Genre"
                    />
                    {r.series && (
                      <span className="text-[var(--ink-faint)]">
                        {r.series}
                        {r.seriesNumber != null ? ` #${r.seriesNumber}` : ""}
                      </span>
                    )}
                    {r.state !== "added" && (
                      <span className="flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                        <button
                          type="button"
                          className="px-1 hover:text-[var(--ink)] disabled:opacity-30"
                          onClick={() => update(r.key, { copies: r.copies - 1 })}
                          disabled={r.copies <= 1 || saving}
                          aria-label="One fewer copy"
                        >
                          −
                        </button>
                        <span className="tabular-nums">
                          {r.existingId ? "+" : ""}
                          {r.copies} {plural(r.copies)}
                        </span>
                        <button
                          type="button"
                          className="px-1 hover:text-[var(--ink)] disabled:opacity-30"
                          onClick={() => update(r.key, { copies: r.copies + 1 })}
                          disabled={r.copies >= 99 || saving}
                          aria-label="One more copy"
                        >
                          +
                        </button>
                      </span>
                    )}
                    {r.existingId && r.state !== "added" && (
                      <span className="text-xs">
                        <Link href={`/book/${r.existingId}`} className="smallcaps text-[var(--accent)] hover:underline">
                          Already on the shelf
                        </Link>
                        <span className="text-[var(--ink-faint)] italic">
                          {r.selected ? " — will add as another copy" : " — tick to add as another copy"}
                        </span>
                      </span>
                    )}
                    {!r.matched && <span className="smallcaps text-xs text-[var(--ink-faint)]">No catalogue match</span>}
                    {r.state === "added" && r.bookId && (
                      <Link href={`/book/${r.bookId}`} className="smallcaps text-xs text-[var(--status-read)] hover:underline">
                        {r.existingId ? `+${r.copies} ${plural(r.copies)} ✓` : r.copies > 1 ? `Added ${r.copies} copies ✓` : "Added ✓"}
                      </Link>
                    )}
                    {r.state === "saving" && <span className="text-xs text-[var(--ink-faint)] italic">adding…</span>}
                    {r.error && <span className="text-xs text-[var(--danger)]">{r.error}</span>}
                  </div>
                </div>
                {r.state !== "added" && (
                  <button
                    type="button"
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className="self-start text-xl text-[var(--ink-faint)] hover:text-[var(--ink)]"
                    aria-label={`Remove ${r.title}`}
                  >
                    ×
                  </button>
                )}
              </li>
            ))}
          </ul>

          <div className="sticky bottom-0 -mx-4 mt-4 flex items-center gap-3 border-t border-[var(--rule)] bg-[var(--paper)]/95 px-4 py-3 backdrop-blur sm:mx-0 sm:px-0">
            <span className="text-sm text-[var(--ink-muted)]">
              {rows.filter((r) => r.state === "added").length > 0 && `${rows.filter((r) => r.state === "added").length} added · `}
              {toAdd.length} selected
            </span>
            <button type="button" onClick={addAll} disabled={saving || toAdd.length === 0} className="btn btn-primary ml-auto">
              {saving ? "Adding…" : `Add ${toAdd.length} ${toAdd.length === 1 ? "book" : "books"}`}
            </button>
          </div>
        </>
      )}

      {coverFor && (
        <CoverPicker
          title={coverFor.title}
          authors={coverFor.authors}
          workKey={coverFor.olWorkKey}
          onClose={() => setCoverFor(null)}
          onPick={(choice) => {
            update(coverFor.key, choice);
            setCoverFor(null);
          }}
        />
      )}
    </div>
  );
}
