"use client";

import { useState } from "react";
import { formatRating } from "@/lib/constants";

export function Stars({
  value,
  onChange,
  size = "text-base",
}: {
  value: number | null;
  onChange?: (v: number | null) => void;
  size?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (!onChange) {
    if (!value) return null;
    return (
      <span className={`${size} inline-flex tracking-[0.1em]`} aria-label={`${value} of 5 stars`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} fill={Math.max(0, Math.min(1, value - n + 1))} />
        ))}
      </span>
    );
  }
  const shown = hover ?? value ?? 0;
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="inline-flex text-2xl leading-none"
        role="radiogroup"
        aria-label="Rating"
        onMouseLeave={() => setHover(null)}
      >
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="relative px-0.5">
            <Star fill={Math.max(0, Math.min(1, shown - n + 1))} />
            {[n - 0.5, n].map((v, half) => (
              <button
                key={v}
                type="button"
                onMouseEnter={() => setHover(Math.max(1, v))}
                onClick={() => onChange(value === Math.max(1, v) ? null : Math.max(1, v))}
                className={`absolute inset-y-0 w-1/2 ${half ? "right-0" : "left-0"}`}
                aria-label={`${Math.max(1, v)} stars`}
              />
            ))}
          </span>
        ))}
      </span>
      <span className="w-8 text-sm text-[var(--ink-faint)] tabular-nums">{shown ? formatRating(shown) : ""}</span>
    </span>
  );
}

function Star({ fill }: { fill: number }) {
  return (
    <span className="relative inline-block text-[var(--rule-strong)]">
      ★
      {fill > 0 && (
        <span className="absolute inset-0 overflow-hidden text-[var(--accent)]" style={{ width: `${fill * 100}%` }}>
          ★
        </span>
      )}
    </span>
  );
}
