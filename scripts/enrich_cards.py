#!/usr/bin/env python3
"""
Adds a "More info" link (Wikipedia, checked to exist) and a short note to cards that don't have them yet.

- People and flags: the Wikipedia page for the answer; the note is the page's one-line description
  (a Wikidata description, public domain). Flags also get "Capital: ..." from the list below.
- IT cards: the Wikipedia article for the topic where one exists; FSLogix cards link to Microsoft's FSLogix docs.
Never copies article text. Never overwrites an existing link or notes. Safe to re-run.

Usage (API running):
    python3 scripts/enrich_cards.py --dry-run        # show what would change
    python3 scripts/enrich_cards.py [--api http://localhost:5072]
"""
import argparse
import json
import sys
import time
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen

# Wikimedia asks automated clients for a contact; set FLASHCARDS_CONTACT yourself (e.g. a URL or email) to add one.
_CONTACT = __import__("os").environ.get("FLASHCARDS_CONTACT", "").strip()
USER_AGENT = "flashcards-enricher/0.1 (local learning app" + (f"; {_CONTACT}" if _CONTACT else "") + ")"

# Answer -> Wikipedia title, where the answer isn't the page title.
TITLES = {
    "Ivory Coast (Côte d'Ivoire)": "Ivory Coast", "Czechia (Czech Republic)": "Czech Republic",
    "Turkey (Türkiye)": "Turkey", "United Arab Emirates (UAE)": "United Arab Emirates", "Georgia": "Georgia (country)",
    "Prophet Muhammad": "Muhammad", "Jesus Christ": "Jesus", "Gautama Buddha": "The Buddha",
    "Queen Elizabeth I": "Elizabeth I", "Queen Elizabeth II": "Elizabeth II", "Princess Diana": "Diana, Princess of Wales",
}

CAPITALS = {
    "Austria": "Vienna", "Bangladesh": "Dhaka", "Belgium": "Brussels", "Benin": "Porto-Novo", "Bulgaria": "Sofia",
    "Colombia": "Bogotá", "Czechia (Czech Republic)": "Prague", "Denmark": "Copenhagen", "Estonia": "Tallinn",
    "Finland": "Helsinki", "France": "Paris", "Gabon": "Libreville", "Germany": "Berlin", "Greece": "Athens",
    "Guinea": "Conakry", "Hungary": "Budapest", "Iceland": "Reykjavík", "Indonesia": "Jakarta", "Ireland": "Dublin",
    "Italy": "Rome", "Ivory Coast (Côte d'Ivoire)": "Yamoussoukro", "Japan": "Tokyo", "Laos": "Vientiane",
    "Latvia": "Riga", "Lithuania": "Vilnius", "Mali": "Bamako", "Netherlands": "Amsterdam", "Nigeria": "Abuja",
    "Norway": "Oslo", "Palau": "Ngerulmud", "Peru": "Lima", "Poland": "Warsaw", "Romania": "Bucharest",
    "Russia": "Moscow", "Sierra Leone": "Freetown", "Sweden": "Stockholm", "Switzerland": "Bern",
    "Thailand": "Bangkok", "Ukraine": "Kyiv", "Yemen": "Sanaa", "Luxembourg": "Luxembourg City",
    "Armenia": "Yerevan", "Bolivia": "Sucre (constitutional), La Paz (seat of government)", "Mauritius": "Port Louis",
    "Botswana": "Gaborone", "Senegal": "Dakar", "Cameroon": "Yaoundé", "Vietnam": "Hanoi", "Somalia": "Mogadishu",
    "Burkina Faso": "Ouagadougou", "Ghana": "Accra", "Georgia": "Tbilisi", "Panama": "Panama City",
    "Jamaica": "Kingston", "Kuwait": "Kuwait City", "United Arab Emirates (UAE)": "Abu Dhabi",
    "Turkey (Türkiye)": "Ankara", "Chile": "Santiago", "Bahamas": "Nassau", "Cuba": "Havana",
}

# IT cards: a word in the answer -> Wikipedia article (only well-known topics with their own article).
IT_TOPICS = [
    ("ReFS", "ReFS"), ("NTFS", "NTFS"), ("GPT", "GUID Partition Table"), ("MBR", "Master boot record"),
    ("diskpart", "Diskpart"), ("chkdsk", "CHKDSK"), ("fsutil", "Fsutil"), ("VSS", "Shadow Copy"),
    ("Storage Spaces Direct", "Storage Spaces Direct"), ("Storage Spaces", "Storage Spaces"),
    ("mirror", "Storage Spaces"), ("Parity", "Storage Spaces"), ("Simple", "Storage Spaces"),
    ("Data Deduplication", "Data deduplication"), ("DFS", "Distributed File System (Microsoft)"),
    ("iSCSI", "iSCSI"), ("BitLocker", "BitLocker"), ("SMB", "Server Message Block"),
    ("Azure File Sync", "Microsoft Azure"), ("VHDX", "VHD (file format)"), ("VHD", "VHD (file format)"),
    ("Storage Replica", "Windows Server 2016"), ("Integrity streams", "ReFS"),
]
FSLOGIX_DOCS = "https://learn.microsoft.com/en-us/fslogix/"


def http_json(url, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = Request(url, data=data, method=method,
                  headers={"User-Agent": USER_AGENT, "Accept": "application/json", "Content-Type": "application/json"})
    with urlopen(req, timeout=30) as res:
        return json.loads(res.read() or "null")


_cache = {}


def wiki(title):
    """(url, description) for an existing, non-disambiguation Wikipedia page, else None."""
    if title in _cache:
        return _cache[title]
    try:
        s = http_json("https://en.wikipedia.org/api/rest_v1/page/summary/" + quote(title.replace(" ", "_"), safe=""))
        result = None if s.get("type") == "disambiguation" else (s["content_urls"]["desktop"]["page"], s.get("description"))
    except HTTPError:
        result = None
    _cache[title] = result
    time.sleep(0.1)  # polite
    return result


def plan_for(card, under):
    """under: the names of the card's tags and every tag above them."""
    answer = card["answer"]
    notes = []
    if "Flags of the world" in under or "Flags" in under:
        found = wiki(TITLES.get(answer, answer))
        if not found:
            return None
        url, desc = found
        if answer in CAPITALS:
            notes.append(f"Capital: {CAPITALS[answer]}")
        if desc:
            notes.append(desc[0].upper() + desc[1:])
        return url, notes
    if "People in history" in under or "Famous people" in under:
        found = wiki(TITLES.get(answer, answer))
        if not found:
            return None
        url, desc = found
        return url, [desc[0].upper() + desc[1:]] if desc else []
    if "FSLogix" in under:
        return FSLOGIX_DOCS, []
    if "Windows storage" in under:
        for word, title in IT_TOPICS:
            if word.lower() in answer.lower():
                found = wiki(title)
                return (found[0], []) if found else None
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", default="http://localhost:5072")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    api = args.api.rstrip("/")

    tags = http_json(f"{api}/api/tags")
    by_id = {t["id"]: t for t in tags}
    by_name = {t["name"].lower(): t for t in tags}

    def above(name):
        """The tag and every tag above it (through all parents)."""
        seen, todo = set(), [by_name.get(name.lower())]
        while todo:
            t = todo.pop()
            if t and t["name"] not in seen:
                seen.add(t["name"])
                todo += [by_id.get(p) for p in t["parentIds"]]
        return seen

    cards = http_json(f"{api}/api/cards")
    changed = skipped = missing = 0
    for card in cards:
        if not card.get("tags"):
            continue
        under = set().union(*(above(t) for t in card["tags"]))
        has_link, has_notes = bool(card.get("infoUrl")), bool(card.get("notes"))
        if has_link and has_notes:
            skipped += 1
            continue
        plan = plan_for(card, under)
        if plan is None:
            missing += 1
            continue
        url, notes = plan
        update = {
            "question": card["question"], "answer": card["answer"], "imagePath": card["imagePath"],
            "infoUrl": card.get("infoUrl") or url,
            "notes": card.get("notes") if has_notes else notes,
        }
        print(f"  {card['answer'][:40]:40} -> {update['infoUrl']}  {(' | '.join(update['notes']))[:70]}")
        if not args.dry_run:
            http_json(f"{api}/api/cards/{card['id']}", "PUT", update)
        changed += 1
    print(f"{'Would update' if args.dry_run else 'Updated'} {changed} cards; {skipped} already had info; "
          f"{missing} without a matching page.")


if __name__ == "__main__":
    sys.exit(main())
