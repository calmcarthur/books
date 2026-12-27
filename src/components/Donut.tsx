import Link from "next/link";

export type Slice = { label: string; value: number; color: string; href?: string; members?: Slice[] };

function Legend({ s, total }: { s: Slice; total: number }) {
  const label = s.href ? (
    <Link href={s.href} className="truncate hover:text-[var(--accent)]">
      {s.label}
    </Link>
  ) : (
    <span className="truncate">{s.label}</span>
  );
  return (
    <>
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
      {label}
      <span className="leader" />
      <span className="tabular-nums text-[var(--ink-muted)]">
        {s.value}
        <span className="ml-1 text-xs text-[var(--ink-faint)]">{total ? Math.round((s.value / total) * 100) : 0}%</span>
      </span>
    </>
  );
}

function arc(cx: number, cy: number, r: number, start: number, end: number): string {
  const p = (a: number) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x1, y1] = p(start);
  const [x2, y2] = p(end);
  const large = end - start > Math.PI ? 1 : 0;
  return `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
}

export function Donut({ title, slices }: { title: string; slices: Slice[] }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  let angle = -Math.PI / 2;
  const gap = slices.length > 1 ? 0.012 : 0;

  return (
    <figure>
      <figcaption className="font-display mb-4 text-center text-xl italic">{title}</figcaption>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <svg viewBox="0 0 120 120" className="w-40 shrink-0" role="img" aria-label={title}>
          {total === 0 ? (
            <circle cx="60" cy="60" r="44" fill="none" stroke="var(--rule)" strokeWidth="18" />
          ) : slices.length === 1 ? (
            <circle cx="60" cy="60" r="44" fill="none" stroke={slices[0].color} strokeWidth="18" />
          ) : (
            slices.map((s) => {
              const sweep = (s.value / total) * Math.PI * 2;
              const d = arc(60, 60, 44, angle + gap, angle + sweep - gap);
              angle += sweep;
              return <path key={s.label} d={d} fill="none" stroke={s.color} strokeWidth="18" />;
            })
          )}
          <text x="60" y="58" textAnchor="middle" className="font-display" fontSize="20" fill="var(--ink)">
            {total}
          </text>
          <text x="60" y="72" textAnchor="middle" fontSize="7" fill="var(--ink-faint)" letterSpacing="1">
            BOOKS
          </text>
        </svg>
        <ul className="w-full text-sm">
          {slices.map((s) =>
            s.members?.length ? (
              <li key={s.label} className="py-0.5">
                <details>
                  <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                    <Legend s={{ ...s, label: `${s.label} (${s.members.length}) ▾` }} total={total} />
                  </summary>
                  <ul className="mt-1 ml-4 border-l border-[var(--rule)] pl-3">
                    {s.members.map((m) => (
                      <li key={m.label} className="flex items-center gap-2 py-0.5">
                        <Legend s={m} total={total} />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ) : (
              <li key={s.label} className="flex items-center gap-2 py-0.5">
                <Legend s={s} total={total} />
              </li>
            ),
          )}
        </ul>
      </div>
    </figure>
  );
}
