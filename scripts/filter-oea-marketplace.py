"""Filter a full OEA07V CSV to marketplace Sld / Adj/RS.

Keep in sync with lib/tire-profit/Models/oea.ts

Accounts: 1119 eBay, 3168 Amazon, 3671 Walmart
Purposes: Sld, Adj/RS (also RS if it appears)

Never overwrites the source archive. Writes a sibling *-marketplace.csv.

  python scripts/filter-oea-marketplace.py
      C:\\MY DOCUMENTS\\oea07v.csv -> oea07v-marketplace.csv

  python scripts/filter-oea-marketplace.py --archives
      every oea07v-20*.csv archive -> oea07v-20*-marketplace.csv

  python scripts/filter-oea-marketplace.py --combine
      one oea07v-marketplace-all.csv from the dated archives
"""

from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

ACCOUNTS = {"1119", "3168", "3671"}
PURPOSES = {"sld", "adj/rs", "rs"}
DOCS = Path(r"C:\MY DOCUMENTS")


def norm_key(name: str) -> str:
    return "".join(ch for ch in (name or "").lower() if ch.isalnum())


def cell(row: dict[str, str], *names: str) -> str:
    wanted = {norm_key(name) for name in names}
    for key, value in row.items():
        if norm_key(key) in wanted:
            return (value or "").strip()
    return ""


def keep(row: dict[str, str]) -> bool:
    account = cell(row, "Account Id", "AccountId", "Account")
    purpose = cell(row, "Trn Pur", "TrnPur", "Transaction Purpose", "Type").lower()
    return account in ACCOUNTS and purpose in PURPOSES


def marketplace_path(source: Path) -> Path:
    if source.stem.endswith("-marketplace"):
        raise ValueError(f"already a marketplace file: {source}")
    return source.with_name(f"{source.stem}-marketplace{source.suffix}")


def filter_file(source: Path, dest: Path) -> tuple[int, int]:
    if dest.resolve() == source.resolve():
        raise ValueError("refusing to overwrite source")
    read = 0
    kept = 0
    dest.parent.mkdir(parents=True, exist_ok=True)
    with source.open(newline="", encoding="utf-8-sig", errors="replace") as incoming:
        reader = csv.DictReader(incoming)
        fieldnames = reader.fieldnames
        if not fieldnames:
            raise ValueError(f"no header: {source}")
        with dest.open("w", newline="", encoding="utf-8") as outgoing:
            writer = csv.DictWriter(outgoing, fieldnames=fieldnames, extrasaction="ignore")
            writer.writeheader()
            for row in reader:
                read += 1
                if keep(row):
                    writer.writerow(row)
                    kept += 1
    return read, kept


def dated_archives(docs: Path) -> list[Path]:
    files = []
    for path in sorted(docs.glob("oea07v-20*.csv")):
        if "marketplace" in path.stem.lower():
            continue
        files.append(path)
    return files


def combine_archives(docs: Path, dest: Path) -> tuple[int, int, int]:
    files = dated_archives(docs)
    if not files:
        raise ValueError(f"no dated OEA archives in {docs}")
    if dest in files:
        raise ValueError("refusing to overwrite an archive")
    read = 0
    kept = 0
    fieldnames = None
    with dest.open("w", newline="", encoding="utf-8") as outgoing:
        writer = None
        for source in files:
            with source.open(newline="", encoding="utf-8-sig", errors="replace") as incoming:
                reader = csv.DictReader(incoming)
                if not reader.fieldnames:
                    continue
                if writer is None:
                    fieldnames = reader.fieldnames
                    writer = csv.DictWriter(outgoing, fieldnames=fieldnames, extrasaction="ignore")
                    writer.writeheader()
                for row in reader:
                    read += 1
                    if keep(row):
                        writer.writerow(row)
                        kept += 1
    return len(files), read, kept


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", nargs="?", type=Path, help="OEA07V CSV to filter")
    parser.add_argument("--archives", action="store_true", help="filter every dated archive")
    parser.add_argument("--combine", action="store_true", help="write oea07v-marketplace-all.csv")
    parser.add_argument("--docs", type=Path, default=DOCS)
    args = parser.parse_args()

    if args.combine:
        dest = args.docs / "oea07v-marketplace-all.csv"
        files, read, kept = combine_archives(args.docs, dest)
        print(f"combine {files} archives read={read} kept={kept} -> {dest}")

    if args.archives:
        for source in dated_archives(args.docs):
            dest = marketplace_path(source)
            read, kept = filter_file(source, dest)
            print(f"{source.name} read={read} kept={kept} -> {dest.name}")

    if args.source or not (args.archives or args.combine):
        source = args.source or (args.docs / "oea07v.csv")
        dest = marketplace_path(source)
        read, kept = filter_file(source, dest)
        print(f"{source.name} read={read} kept={kept} -> {dest.name}")

    return 0


if __name__ == "__main__":
    sys.exit(main())
