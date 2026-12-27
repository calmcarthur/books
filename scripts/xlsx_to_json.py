"""Snapshot the Shelf sheet of books.xlsx into seed/books.json.

Run inside the project venv:  npm run snapshot [-- /path/to/books.xlsx]
"""

import json
import sys
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook

DEFAULT_XLSX = Path.home() / "Library/Mobile Documents/com~apple~CloudDocs/books.xlsx"
OUT = Path(__file__).resolve().parent.parent / "seed" / "books.json"

STATUS = {
    "Yes": "read",
    "Want to Read": "want",
    "Reading": "reading",
    "Yet to Finish": "dnf",
    "Zero": "wont",
}
OWNERSHIP = {"Yes": "owned", "Want to Buy": "want_to_buy", "No": "not_owned"}
GENRE_FIXES = {"Pyschology": "Psychology"}

# Typos and inconsistent spellings in the spreadsheet, corrected on import.
TITLE_FIXES = {
    "The Coud Chamber": "The Cloud Chamber",
    "Memories, Deams, Reflection": "Memories, Dreams, Reflections",
    "Books v. Cigaretts": "Books v. Cigarettes",
    "The Metamorphis": "The Metamorphosis",
    "The Metamorphis and Other Stories": "The Metamorphosis and Other Stories",
    "The 40 Hour Workweek": "The 4-Hour Workweek",
    "Golden Sun": "Golden Son",
    "Point blank": "Point Blanc",
    "Keep Aspidistra Flying": "Keep the Aspidistra Flying",
    "There are River in the Sky": "There Are Rivers in the Sky",
    "Uncle Toms Cabin": "Uncle Tom's Cabin",
    "The Hitchhikers Guide to the Galaxy": "The Hitchhiker's Guide to the Galaxy",
    "Children of Hurin": "The Children of Húrin",
    "Y": "The Three-Body Problem",
    "Freezing Order: A True Story of Russian Money Laundering, Murder,and Surviving Vladimir Putin's Wrath":
        "Freezing Order: A True Story of Russian Money Laundering, Murder, and Surviving Vladimir Putin's Wrath",
}
AUTHOR_FIXES = {
    "Anton Checkov": "Anton Chekhov",
    "Sophocoles": "Sophocles",
    "Tom Hardy": "Thomas Hardy",
    "Jonathon Swift": "Jonathan Swift",
    "C.S. Lewis": "C. S. Lewis",
    "D.J. MacHale": "D. J. MacHale",
    "Descartes": "René Descartes",
    "Arthur Clarke": "Arthur C. Clarke",
    "C.G. Jung": "C. G. Jung",
    "E.T.A Hoffmann": "E. T. A. Hoffmann",
    "Robert M Pirsig": "Robert M. Pirsig",
    "Jerome David Salinger": "J. D. Salinger",
}
SERIES_FIXES = {
    "Micheal Vey": "Michael Vey",
    "The Metamorphis and Other Stories": "The Metamorphosis and Other Stories",
}


def fix_authors(text):
    return ", ".join(AUTHOR_FIXES.get(a.strip(), a.strip()) for a in text.split(","))


def clean(value):
    if value is None:
        return None
    text = str(value).replace("\xa0", " ")
    text = " ".join(text.split())
    return text or None


def parse_number(value):
    text = clean(value)
    if text is None:
        return None
    num = float(text)
    return int(num) if num.is_integer() else num


def main():
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_XLSX
    ws = load_workbook(src, data_only=True)["Shelf"]
    rows = ws.iter_rows(min_row=1, max_col=9, values_only=True)
    header = [clean(h) for h in next(rows)]
    expected = ["Title", "Authors", "Read?", "Own?", "Classic?", "Related", "#", "Year Read", "Genre"]
    if header != expected:
        sys.exit(f"Unexpected header: {header}")

    books, problems = [], []
    for i, row in enumerate(rows, start=2):
        title, authors, read, own, classic, related, num, year, genre = row
        if clean(title) is None:
            continue
        status = STATUS.get(clean(read))
        ownership = OWNERSHIP.get(clean(own))
        if status is None or ownership is None:
            problems.append(f"row {i}: read={read!r} own={own!r}")
            continue

        year_text = clean(year)
        year_read, year_approx = None, False
        if year_text == "<= 2021":
            year_read, year_approx = 2021, True
        elif year_text:
            year_read = int(float(year_text))

        genre_text = clean(genre)
        title_text = clean(title)
        series_text = clean(related)
        books.append(
            {
                "title": TITLE_FIXES.get(title_text, title_text),
                "authors": fix_authors(clean(authors) or "Unknown"),
                "status": status,
                "ownership": ownership,
                "isClassic": clean(classic) == "Yes",
                "series": SERIES_FIXES.get(series_text, series_text),
                "seriesNumber": parse_number(num),
                "yearRead": year_read,
                "yearReadApprox": year_approx,
                "genre": GENRE_FIXES.get(genre_text, genre_text),
            }
        )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(books, indent=1, ensure_ascii=False) + "\n")

    status_counts = Counter(b["status"] for b in books)
    own_counts = Counter(b["ownership"] for b in books)
    dupes = [t for t, n in Counter(b["title"].lower() for b in books).items() if n > 1]
    print(f"Wrote {len(books)} books to {OUT}")
    print("status:", dict(status_counts))
    print("ownership:", dict(own_counts))
    if dupes:
        print("duplicate titles (kept):", dupes)
    if problems:
        print("skipped rows:", *problems, sep="\n  ")


if __name__ == "__main__":
    main()
