"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, useRef, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { OWNERSHIP_LABEL, OWNERSHIP_ORDER, STATUS_LABEL, STATUS_ORDER, titleKey } from "@/lib/constants";
import type { BookDetail, Ownership, ScanCandidate, Status } from "@/lib/types";
import { BookCover } from "./BookCover";
import { CoverPicker } from "./CoverPicker";
import { Stars } from "./Stars";

type Row = {
  key: string;
  selected: boolean;
  title: string;
  authors: string;
  genre: string;
  series: string | null;
  seriesNumber: number | null;
  coverId: number | null;
  coverUrl: string | null;
  olWorkKey: string | null;
  isbn: string | null;
  pages: number | null;
  firstPublished: number | null;
  matched: boolean;
  existingId: string | null;
  /** The matched book is only wished for, so adding it means it's now owned. */
  existingWanted: boolean;
  copies: number;
  status: Status;
  ownership: Ownership;
  yearRead: string;
  tags: string;
  rating: number | null;
  notes: string;
  notesOpen: boolean;
  state: "idle" | "saving" | "added" | "error";
  error?: string;
  bookId?: string;
};

type Defaults = Pick<Row, "status" | "ownership" | "yearRead" | "tags">;

const MAX_EDGE = 2000;
const MAX_LINES = 40;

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

function toRow(c: ScanCandidate, owned: Map<string, string>, defaults: Defaults): Row {
  const existingId = c.existingId ?? owned.get(titleKey(c.guess.title)) ?? null;
  return {
    key: crypto.randomUUID(),
    selected: !existingId,
    title: c.guess.title,
    authors: c.guess.authors || c.match?.authors || "",
    genre: c.guess.genre ?? "",
    series: c.guess.series,
    seriesNumber: c.guess.seriesNumber,
    coverId: c.match?.coverId ?? null,
    coverUrl: c.match?.coverUrl ?? null,
    olWorkKey: c.match?.olWorkKey ?? null,
    isbn: c.match?.isbn ?? null,
    pages: c.match?.pages ?? null,
    firstPublished: c.match?.firstPublished ?? null,
    matched: Boolean(c.match),
    existingId,
    existingWanted: Boolean(existingId) && c.existingOwnership != null && c.existingOwnership !== "owned",
    copies: 1,
    ...defaults,
    tags: c.guess.isClassic ? addTag(defaults.tags, "classic") : defaults.tags,
    rating: null,
    notes: "",
    notesOpen: false,
    state: "idle",
  };
}

/** One row per title; repeats within a single photo or list are extra copies of the same book. */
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
const splitTags = (s: string) => [...new Set(s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))];
const addTag = (existing: string, tag: string) => splitTags([existing, tag].join(",")).join(", ");
const hasRead = (s: Status) => s === "read" || s === "dnf";

type Props = {
  mode: "photo" | "list";
  genres: string[];
  allTags: string[];
  owned: Map<string, string>;
  enabled: boolean;
};

export function BulkAdd({ mode, genres, allTags, owned, enabled }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [working, setWorking] = useState<{ done: number; total: number } | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [defaults, setDefaults] = useState<Defaults>({ status: "want", ownership: "owned", yearRead: "", tags: "" });
  const [tagDraft, setTagDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [coverFor, setCoverFor] = useState<Row | null>(null);

  const update = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /** Change a default and push it onto every row not yet added. */
  function applyAll(patch: Partial<Defaults>) {
    setDefaults((d) => ({ ...d, ...patch }));
    setRows((rs) => rs.map((r) => (r.state === "added" ? r : { ...r, ...patch })));
  }

  function tagAll() {
    const tag = tagDraft.trim().toLowerCase();
    if (!tag) return;
    setDefaults((d) => ({ ...d, tags: addTag(d.tags, tag) }));
    setRows((rs) => rs.map((r) => (r.state === "added" ? r : { ...r, tags: addTag(r.tags, tag) })));
    setTagDraft("");
  }

  function addCandidates(candidates: ScanCandidate[]) {
    setRows((rs) => {
      const seen = new Set(rs.map((r) => titleKey(r.title)));
      const fresh = mergeCopies(candidates.map((c) => toRow(c, owned, defaults))).filter((r) => !seen.has(titleKey(r.title)));
      return [...rs, ...fresh];
    });
  }

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setScanError(null);
    setWorking({ done: 0, total: files.length });
    for (const [i, file] of files.entries()) {
      try {
        const image = await toJpegDataUrl(file);
        const { candidates } = await apiFetch<{ candidates: ScanCandidate[] }>("/api/scan", {
          method: "POST",
          body: JSON.stringify({ image }),
        });
        addCandidates(candidates);
        if (!candidates.length) setScanError("Couldn’t make out any books in that photo — try closer, with less glare.");
      } catch (err) {
        setScanError(err instanceof Error ? err.message : "Could not read the photo.");
      }
      setWorking({ done: i + 1, total: files.length });
    }
    setWorking(null);
  }

  const lines = text
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);

  async function lookUpList() {
    if (!lines.length) return;
    setScanError(null);
    setWorking({ done: 0, total: lines.length });
    try {
      const { candidates } = await apiFetch<{ candidates: ScanCandidate[] }>("/api/scan", {
        method: "POST",
        body: JSON.stringify({ titles: lines.slice(0, MAX_LINES) }),
      });
      addCandidates(candidates);
      setText(lines.length > MAX_LINES ? lines.slice(MAX_LINES).join("\n") : "");
      if (lines.length > MAX_LINES) setScanError(`Looked up the first ${MAX_LINES} — the rest are still in the box.`);
    } catch (err) {
      setScanError(err instanceof Error ? err.message : "Could not look those up.");
    }
    setWorking(null);
  }

  const toAdd = rows.filter((r) => r.selected && r.state !== "added");

  async function addAll() {
    setSaving(true);
    for (const r of toAdd) {
      update(r.key, { state: "saving", error: undefined });
      try {
        if (r.existingId) {
          if (r.ownership !== "owned") throw new Error("Already on the shelf");
          const { book: current } = await apiFetch<{ book: BookDetail }>(`/api/books/${r.existingId}`);
          const patch =
            current.ownership === "owned" ? { copies: Math.min(99, current.copies + r.copies) } : { ownership: "owned", copies: r.copies };
          await apiFetch(`/api/books/${r.existingId}`, { method: "PATCH", body: JSON.stringify(patch) });
          update(r.key, { state: "added", selected: false, bookId: r.existingId });
          continue;
        }
        const year = Number(r.yearRead);
        const { book } = await apiFetch<{ book: BookDetail }>("/api/books", {
          method: "POST",
          body: JSON.stringify({
            title: r.title,
            authors: r.authors || "Unknown",
            status: r.status,
            ownership: r.ownership,
            yearRead: hasRead(r.status) && year ? year : null,
            rating: hasRead(r.status) ? r.rating : null,
            notes: r.notes.trim() || null,
            genre: r.genre || null,
            series: r.series,
            seriesNumber: r.seriesNumber,
            coverId: r.coverId,
            coverUrl: r.coverUrl,
            olWorkKey: r.olWorkKey,
            isbn: r.isbn,
            pages: r.pages,
            firstPublished: r.firstPublished,
            copies: r.ownership === "owned" ? r.copies : 1,
            tags: splitTags(r.tags),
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

  if (mode === "photo" && !enabled) {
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

  const live = rows.filter((r) => r.state !== "added");
  const allSame = <K extends keyof Defaults>(k: K, v: Defaults[K]) => live.length > 0 && live.every((r) => r[k] === v);

  return (
    <div className="mt-6">
      {mode === "photo" ? (
        <>
          <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={onFiles} />
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={Boolean(working)}
            className="flex w-full flex-col items-center justify-center rounded-md border-2 border-dashed border-[var(--rule-strong)] px-6 py-10 text-center transition-colors hover:border-[var(--accent)] hover:bg-[var(--paper-raised)]"
          >
            <span className="font-display text-2xl">
              {working
                ? `Reading photo ${Math.min(working.done + 1, working.total)} of ${working.total}…`
                : rows.length
                  ? "Add another photo"
                  : "Take or choose a photo"}
            </span>
            <span className="mt-1 text-[var(--ink-muted)] italic">
              {working ? "Squinting at the spines — this takes a few seconds." : "Spines on a shelf, a stack from the side, or covers. Several at once is fine."}
            </span>
          </button>
        </>
      ) : (
        <div>
          <textarea
            className="field min-h-44 w-full resize-y leading-relaxed"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={"One book per line — rough titles are fine, add the author if it’s ambiguous.\n\nin a lonely place\npachinko\nlonesome dove"}
            disabled={Boolean(working)}
            aria-label="Book titles, one per line"
          />
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm text-[var(--ink-muted)]">
              {lines.length ? `${lines.length} ${lines.length === 1 ? "title" : "titles"}` : ""}
            </span>
            <button type="button" onClick={lookUpList} disabled={!lines.length || Boolean(working)} className="btn btn-primary ml-auto">
              {working ? `Looking up ${Math.min(working.total, MAX_LINES)}…` : rows.length ? "Look up more" : "Look them up"}
            </button>
          </div>
        </div>
      )}
      {scanError && <p className="mt-3 text-[var(--danger)]">{scanError}</p>}

      {rows.length > 0 && (
        <>
          <div className="mt-6 grid gap-3 rounded-md border border-[var(--rule)] p-3">
            <p className="smallcaps text-xs text-[var(--ink-faint)]">Set for all — then tweak any book below</p>
            <div>
              <span className="label">Status</span>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_ORDER.map((s) => (
                  <button key={s} type="button" className="chip" data-active={allSame("status", s)} onClick={() => applyAll({ status: s })}>
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="label">Shelf</span>
              <div className="flex flex-wrap gap-1.5">
                {OWNERSHIP_ORDER.map((o) => (
                  <button key={o} type="button" className="chip" data-active={allSame("ownership", o)} onClick={() => applyAll({ ownership: o })}>
                    {OWNERSHIP_LABEL[o]}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              <label className="block">
                <span className="label">Year read</span>
                <input
                  className="field w-28"
                  inputMode="numeric"
                  placeholder="e.g. 2024"
                  value={defaults.yearRead}
                  onChange={(e) => applyAll({ yearRead: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                />
              </label>
              <div>
                <span className="label">Tag all</span>
                <div className="flex gap-2">
                  <input
                    className="field w-44"
                    list="bulk-tags"
                    placeholder="e.g. good rec"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        tagAll();
                      }
                    }}
                  />
                  <button type="button" className="btn" onClick={tagAll} disabled={!tagDraft.trim()}>
                    Tag
                  </button>
                </div>
              </div>
            </div>
          </div>

          <datalist id="bulk-genres">
            {genres.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          <datalist id="bulk-tags">
            {allTags.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>

          <ul className="mt-4 divide-y divide-[var(--rule)]/70">
            {rows.map((r) => {
              const done = r.state === "added";
              return (
                <li key={r.key} className={`flex gap-3 py-3 ${r.selected || done ? "" : "opacity-55"}`}>
                  <input
                    type="checkbox"
                    className="mt-2 h-4 w-4 shrink-0"
                    checked={r.selected}
                    disabled={done || saving}
                    onChange={(e) => update(r.key, { selected: e.target.checked })}
                    aria-label={`Include ${r.title}`}
                  />
                  <div className="w-14 shrink-0">
                    <BookCover book={r} size="S" />
                    {!done && (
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
                      disabled={done}
                      aria-label="Title"
                    />
                    <input
                      className="w-full border-b border-transparent bg-transparent text-[var(--ink-muted)] italic outline-none focus:border-[var(--rule-strong)]"
                      value={r.authors}
                      placeholder="Author"
                      onChange={(e) => update(r.key, { authors: e.target.value })}
                      disabled={done}
                      aria-label="Author"
                    />
                    {!r.existingId && !done && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                        <input
                          list="bulk-genres"
                          className="w-40 border-b border-[var(--rule)] bg-transparent outline-none focus:border-[var(--rule-strong)]"
                          value={r.genre}
                          placeholder="Genre"
                          onChange={(e) => update(r.key, { genre: e.target.value })}
                          aria-label="Genre"
                        />
                        <select
                          className="border-b border-[var(--rule)] bg-transparent outline-none"
                          value={r.status}
                          onChange={(e) => update(r.key, { status: e.target.value as Status })}
                          aria-label="Status"
                        >
                          {STATUS_ORDER.map((s) => (
                            <option key={s} value={s}>
                              {STATUS_LABEL[s]}
                            </option>
                          ))}
                        </select>
                        {hasRead(r.status) && (
                          <input
                            className="w-16 border-b border-[var(--rule)] bg-transparent outline-none focus:border-[var(--rule-strong)]"
                            inputMode="numeric"
                            placeholder="Year"
                            value={r.yearRead}
                            onChange={(e) => update(r.key, { yearRead: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                            aria-label="Year read"
                          />
                        )}
                        <select
                          className="border-b border-[var(--rule)] bg-transparent outline-none"
                          value={r.ownership}
                          onChange={(e) => update(r.key, { ownership: e.target.value as Ownership })}
                          aria-label="Shelf"
                        >
                          {OWNERSHIP_ORDER.map((o) => (
                            <option key={o} value={o}>
                              {OWNERSHIP_LABEL[o]}
                            </option>
                          ))}
                        </select>
                        <input
                          list="bulk-tags"
                          className="w-40 border-b border-[var(--rule)] bg-transparent outline-none focus:border-[var(--rule-strong)]"
                          value={r.tags}
                          placeholder="Tags, comma separated"
                          onChange={(e) => update(r.key, { tags: e.target.value })}
                          aria-label="Tags"
                        />
                      </div>
                    )}
                    {!r.existingId && !done && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
                        {hasRead(r.status) && (
                          <Stars value={r.rating} onChange={(rating) => update(r.key, { rating })} size="text-lg" />
                        )}
                        {!r.notesOpen && (
                          <button
                            type="button"
                            className="link text-[var(--ink-muted)]"
                            onClick={() => update(r.key, { notesOpen: true })}
                          >
                            + notes
                          </button>
                        )}
                      </div>
                    )}
                    {!r.existingId && !done && r.notesOpen && (
                      <textarea
                        className="field min-h-16 text-sm"
                        value={r.notes}
                        autoFocus
                        placeholder="Thoughts, quotes, who lent it to you…"
                        onChange={(e) => update(r.key, { notes: e.target.value })}
                        aria-label="Notes"
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {r.series && (
                        <span className="text-[var(--ink-faint)]">
                          {r.series}
                          {r.seriesNumber != null ? ` #${r.seriesNumber}` : ""}
                        </span>
                      )}
                      {!done && (r.ownership === "owned" || r.existingId) && (
                        <span className="flex items-center gap-1 text-[var(--ink-muted)]">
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
                            {r.existingId && !r.existingWanted ? "+" : ""}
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
                      {r.existingId && !done && (
                        <span>
                          <Link href={`/book/${r.existingId}`} className="smallcaps text-[var(--accent)] hover:underline">
                            {r.existingWanted ? "On your wish list" : "Already on the shelf"}
                          </Link>
                          <span className="text-[var(--ink-faint)] italic">
                            {r.existingWanted
                              ? r.selected
                                ? " — will mark as owned"
                                : " — tick if you’ve got it now"
                              : r.selected
                                ? " — will add as another copy"
                                : " — tick to add as another copy"}
                          </span>
                        </span>
                      )}
                      {!r.matched && <span className="smallcaps text-[var(--ink-faint)]">No catalogue match</span>}
                      {done && r.bookId && (
                        <Link href={`/book/${r.bookId}`} className="smallcaps text-[var(--status-read)] hover:underline">
                          {r.existingWanted ? "Now owned ✓" : r.existingId ? `+${r.copies} ${plural(r.copies)} ✓` : r.copies > 1 ? `Added ${r.copies} copies ✓` : "Added ✓"}
                        </Link>
                      )}
                      {r.state === "saving" && <span className="text-[var(--ink-faint)] italic">adding…</span>}
                      {r.error && <span className="text-[var(--danger)]">{r.error}</span>}
                    </div>
                  </div>
                  {!done && (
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
              );
            })}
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
