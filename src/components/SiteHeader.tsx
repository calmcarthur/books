"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useEditMode } from "./EditMode";

const NAV = [
  { href: "/", label: "Library" },
  { href: "/authors", label: "Authors" },
  { href: "/tags", label: "Tags" },
  { href: "/stats", label: "Stats" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { editing, openUnlock, exit } = useEditMode();
  const clicks = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onWordmarkClick() {
    clicks.current += 1;
    if (timer.current) clearTimeout(timer.current);
    if (clicks.current >= 5) {
      clicks.current = 0;
      if (!editing) openUnlock();
      return;
    }
    timer.current = setTimeout(() => {
      clicks.current = 0;
    }, 1200);
  }

  return (
    <header className="mx-auto w-full max-w-6xl px-4 pt-8 pb-6 text-center sm:px-8 sm:pt-12">
      <button type="button" onClick={onWordmarkClick} className="select-none">
        <span className="smallcaps block text-xs text-[var(--ink-faint)]">Est. 2003</span>
        <span className="font-display block text-4xl italic sm:text-5xl">Cal&rsquo;s Library</span>
      </button>
      <nav className="mt-4 flex items-center justify-center gap-3 text-[var(--ink-muted)]">
        {[...NAV, ...(editing ? [{ href: "/add", label: "Add" }] : [])].map((item, i) => {
          const active =
            item.href === "/"
              ? pathname === "/" || pathname.startsWith("/book")
              : pathname.startsWith(item.href);
          return (
            <span key={item.href} className="flex items-center gap-3">
              {i > 0 && <span className="text-[var(--rule-strong)]">·</span>}
              <Link
                href={item.href}
                className={`smallcaps transition-colors hover:text-[var(--ink)] ${
                  active
                    ? "text-[var(--ink)] underline decoration-[var(--accent)] underline-offset-[6px]"
                    : ""
                }`}
              >
                {item.label}
              </Link>
            </span>
          );
        })}
      </nav>
      {editing && (
        <div className="mt-3 flex items-center justify-center gap-2 text-sm text-[var(--accent)]">
          <span className="smallcaps">Editing</span>
          <span className="text-[var(--rule-strong)]">·</span>
          <button type="button" onClick={exit} className="link text-[var(--ink-muted)]">
            exit
          </button>
        </div>
      )}
    </header>
  );
}
