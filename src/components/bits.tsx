import { STATUS_LABEL } from "@/lib/constants";
import type { Book, Status } from "@/lib/types";

export function StatusMark({ status, className = "" }: { status: Status; className?: string }) {
  return (
    <span
      className={`smallcaps whitespace-nowrap ${className}`}
      style={{ color: `var(--status-${status})` }}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Stars({
  value,
  onChange,
  size = "text-base",
}: {
  value: number | null;
  onChange?: (v: number | null) => void;
  size?: string;
}) {
  if (!onChange) {
    if (!value) return null;
    return (
      <span className={`${size} tracking-[0.1em] text-[var(--accent)]`} aria-label={`${value} of 5`}>
        {"★".repeat(value)}
        <span className="text-[var(--rule-strong)]">{"★".repeat(5 - value)}</span>
      </span>
    );
  }
  return (
    <span className={`${size} inline-flex`} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(value === n ? null : n)}
          className={`px-0.5 text-2xl leading-none ${
            value && n <= value ? "text-[var(--accent)]" : "text-[var(--rule-strong)]"
          }`}
          aria-label={`${n} star${n > 1 ? "s" : ""}`}
        >
          ★
        </button>
      ))}
    </span>
  );
}

export function yearLabel(book: Pick<Book, "yearRead" | "yearReadApprox">): string | null {
  if (!book.yearRead) return null;
  return book.yearReadApprox ? `≤ ${book.yearRead}` : String(book.yearRead);
}

export function seriesLabel(book: Pick<Book, "series" | "seriesNumber">): string | null {
  if (!book.series) return null;
  return book.seriesNumber != null ? `${book.series} #${book.seriesNumber}` : book.series;
}

const ROMAN: [number, string][] = [
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function roman(n: number): string {
  let out = "";
  for (const [v, s] of ROMAN) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

export function ChapterHeading({
  index,
  title,
  count,
}: {
  index?: number;
  title: string;
  count?: number;
}) {
  return (
    <div className="mt-10 mb-5 flex items-baseline gap-3">
      {index != null && (
        <span className="font-display text-xl text-[var(--accent)] italic">{roman(index)}.</span>
      )}
      <h2 className="font-display text-2xl sm:text-3xl">{title}</h2>
      <span className="leader" />
      {count != null && <span className="text-sm text-[var(--ink-faint)] tabular-nums">{count}</span>}
    </div>
  );
}
