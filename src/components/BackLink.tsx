"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

const ENTRIES_KEY = "books_nav_entries";
let previous: string | null = null;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const pathOf = (url: string) => url.split("?")[0];

type NavigationApi = { currentEntry: { index: number } | null };

/**
 * Records which in-site URL sits at each position of this tab's history, so the back link can
 * name the page router.back() will land on. Without the Navigation API it falls back to a plain link.
 */
export function NavTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    const index = (window as unknown as { navigation?: NavigationApi }).navigation?.currentEntry?.index;
    if (index == null || index < 0) return;
    const qs = searchParams.toString();
    let entries: Record<string, string> = {};
    try {
      entries = JSON.parse(sessionStorage.getItem(ENTRIES_KEY) ?? "{}");
    } catch {}
    entries[index] = qs ? `${pathname}?${qs}` : pathname;
    sessionStorage.setItem(ENTRIES_KEY, JSON.stringify(entries));
    const prev = entries[index - 1] ?? null;
    previous = prev && pathOf(prev) !== pathname ? prev : null;
    listeners.forEach((fn) => fn());
  }, [pathname, searchParams]);
  return null;
}

function labelFor(url: string): string {
  const path = pathOf(url);
  if (path === "/") return "Library";
  if (path === "/authors") return "Authors";
  if (path.startsWith("/authors/")) return decodeURIComponent(path.slice("/authors/".length));
  if (path === "/tags") return "Tags";
  if (path === "/stats") return "Stats";
  if (path === "/add") return "Add";
  return "Back";
}

export function BackLink({ fallbackHref, fallbackLabel }: { fallbackHref: string; fallbackLabel: string }) {
  const router = useRouter();
  const prev = useSyncExternalStore(subscribe, () => previous, () => null);
  return (
    <Link
      href={prev ?? fallbackHref}
      onClick={(e) => {
        if (!prev) return;
        e.preventDefault();
        router.back();
      }}
      className="smallcaps text-sm text-[var(--ink-muted)] hover:text-[var(--ink)]"
    >
      ← {prev ? labelFor(prev) : fallbackLabel}
    </Link>
  );
}
