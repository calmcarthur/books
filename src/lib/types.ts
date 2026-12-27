export type Status = "reading" | "want" | "read" | "dnf" | "wont";
export type Ownership = "owned" | "want_to_buy" | "not_owned";

export type Book = {
  id: string;
  title: string;
  authors: string;
  status: Status;
  ownership: Ownership;
  isClassic: boolean;
  genre: string | null;
  series: string | null;
  seriesNumber: number | null;
  yearRead: number | null;
  yearReadApprox: boolean;
  finishedOn: string | null;
  rating: number | null;
  notes: string | null;
  coverId: number | null;
  coverUrl: string | null;
  olWorkKey: string | null;
  isbn: string | null;
  pages: number | null;
  firstPublished: number | null;
  copies: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
};

export type BookDetail = Book & { description: string | null };

export type Tag = { id: string; name: string; count: number };

/** Fields accepted on create / update. */
export type BookInput = {
  title: string;
  authors: string;
  status: Status;
  ownership: Ownership;
  isClassic: boolean;
  genre: string | null;
  series: string | null;
  seriesNumber: number | null;
  yearRead: number | null;
  yearReadApprox: boolean;
  finishedOn: string | null;
  rating: number | null;
  notes: string | null;
  coverId: number | null;
  coverUrl: string | null;
  olWorkKey: string | null;
  isbn: string | null;
  pages: number | null;
  firstPublished: number | null;
  copies: number;
  description: string | null;
  tags: string[];
};

export type ScanCandidate = {
  guess: {
    title: string;
    authors: string;
    genre: string | null;
    series: string | null;
    seriesNumber: number | null;
    isClassic: boolean;
  };
  match: LookupResult | null;
  existingId: string | null;
  existingOwnership?: Ownership | null;
};

export type LookupResult = {
  source: "openlibrary" | "google";
  title: string;
  authors: string;
  coverId: number | null;
  coverUrl: string | null;
  olWorkKey: string | null;
  isbn: string | null;
  pages: number | null;
  firstPublished: number | null;
  description: string | null;
  genre: string | null;
  series: string | null;
  seriesNumber: number | null;
  editionCount?: number;
};
