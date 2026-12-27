"use client";

import { useEditMode } from "./EditMode";

export function SiteFooter() {
  const { editing, exit } = useEditMode();
  if (!editing) return null;
  return (
    <footer className="mx-auto w-full max-w-6xl px-4 pb-10 text-center text-xs text-[var(--ink-faint)] sm:px-8">
      Editing is unlocked on this device ·{" "}
      <button
        type="button"
        onClick={() => {
          if (confirm("Lock editing on this device? You’ll need the password to edit again.")) exit();
        }}
        className="link"
      >
        lock
      </button>
    </footer>
  );
}
