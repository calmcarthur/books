"use client";

import { useState } from "react";
import { coverSrc } from "@/lib/constants";

const CLOTH = ["#6b2d2d", "#2f4a3a", "#2c3e5c", "#7a5a2e", "#4a3b5c", "#5b5348", "#3f5a5e", "#5c3a2e"];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

type Props = {
  book: { title: string; authors: string; coverId: number | null; coverUrl: string | null };
  size?: "S" | "M" | "L";
  className?: string;
};

/** Cover image, or a typeset cloth binding when there's no cover (or it fails to load). */
export function BookCover({ book, size = "M", className = "" }: Props) {
  const src = coverSrc(book, size);
  const [failed, setFailed] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const showImage = src && failed !== src;

  return (
    <div
      className={`book-shadow relative aspect-[2/3] overflow-hidden rounded-[2px_4px_4px_2px] bg-[var(--paper-sunk)] ${className}`}
    >
      {(!showImage || loaded !== src) && <ClothCover title={book.title} authors={book.authors} />}
      {showImage && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) setLoaded(src);
          }}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${
            loaded === src ? "opacity-100" : "opacity-0"
          }`}
        />
      )}
    </div>
  );
}

function ClothCover({ title, authors }: { title: string; authors: string }) {
  const color = CLOTH[hash(title) % CLOTH.length];
  const short = title.split(":")[0];
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col items-center justify-between px-[10%] py-[14%] text-center text-[#f3ead8]"
      style={{
        background: `linear-gradient(135deg, rgba(255,255,255,0.08), rgba(0,0,0,0.12)), ${color}`,
        containerType: "inline-size",
      }}
    >
      <div className="w-full border-t border-[#e8d9b5]/50" />
      <div className="font-display leading-[1.05]" style={{ fontSize: "clamp(8px, 13cqi, 22px)" }}>
        {short}
      </div>
      <div className="w-full">
        <div className="smallcaps opacity-80" style={{ fontSize: "clamp(7px, 8cqi, 13px)" }}>
          {authors.split(",")[0]}
        </div>
        <div className="mt-[8%] w-full border-t border-[#e8d9b5]/50" />
      </div>
    </div>
  );
}
