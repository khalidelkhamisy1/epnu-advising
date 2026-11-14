#!/usr/bin/env python3
"""
Data-scrub gate. Fails (exit 1) if ANY real value seen in the user's recordings appears in the video.

Usage:
  python3 scripts/scrub_check.py refs/forbidden.txt src [public/script.txt refs/words.txt ...]

refs/forbidden.txt — one real value per line, collected from EVERY contact sheet of the recordings:
  person names (full + each first/last name ≥ 3 letters), user/account names, titles with names
  (e.g. "Eng. X"), company/client/supplier names, project names, item/task names, file names, phone
  numbers, e-mails, domains/URLs, amounts, codes/IDs (e.g. a contact code), dates, addresses/areas, the real
  product name if it contains a person's name. Lines starting with # are comments.

Matching is Arabic-normalised (alef/hamza forms, final ya and ta marbuta, diacritics, tatweel, spaces) and
case-insensitive for Latin; numbers are matched with and without thousands separators.
UI labels (menu/tab/button names) must NOT be in forbidden.txt — they stay identical to the product.
"""
import pathlib
import re
import sys

AR_DIAC = re.compile("[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]")


def norm(s: str) -> str:
    s = AR_DIAC.sub("", s)
    s = re.sub("[\u0623\u0625\u0622\u0671]", "\u0627", s)
    s = s.translate(str.maketrans("\u0649\u0629\u0624\u0626", "\u064a\u0647\u0648\u064a"))
    s = s.translate(str.maketrans("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669", "0123456789"))
    s = s.lower()
    s = re.sub(r"(?<=\d)[,\u066c.](?=\d{3}\b)", "", s)  # 250,000 → 250000
    s = re.sub(r"\s+", " ", s)
    return s


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    terms = []
    for line in pathlib.Path(sys.argv[1]).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#"):
            terms.append((line, norm(line)))
    if not terms:
        print("forbidden list is empty — fill it from the recordings first")
        return 2
    files = []
    for target in sys.argv[2:]:
        p = pathlib.Path(target)
        if p.is_dir():
            files += [f for f in p.rglob("*") if f.suffix in {".ts", ".tsx", ".js", ".json", ".md", ".txt", ".html", ".css"}]
        elif p.exists():
            files.append(p)
    hits = 0
    for f in files:
        text = f.read_text(encoding="utf-8", errors="ignore")
        for i, raw_line in enumerate(text.splitlines(), 1):
            n = norm(raw_line)
            for raw, t in terms:
                if not t:
                    continue
                if t.isdigit():
                    found = re.search(rf"(?<!\d){re.escape(t)}(?!\d)", n)
                elif re.fullmatch(r"[a-z0-9 .\-_@]+", t):
                    found = re.search(rf"(?<![a-z]){re.escape(t)}(?![a-z])", n)
                else:
                    found = t in n
                if found:
                    hits += 1
                    print(f"LEAK  {f}:{i}  «{raw}»  →  {raw_line.strip()[:110]}")
    print(f"\nchecked {len(files)} files against {len(terms)} forbidden values → {hits} leak(s)")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main())
