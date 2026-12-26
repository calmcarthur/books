import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="font-display text-3xl italic">This page is missing from the shelf.</p>
      <Link href="/" className="link mt-4 inline-block text-[var(--ink-muted)]">
        Return to the library
      </Link>
    </div>
  );
}
