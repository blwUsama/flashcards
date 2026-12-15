#!/usr/bin/env python3
"""
Export the cards of a running app as deck files, so they can be committed and seeded on every machine.

One deck per main tag (a card's first tag): decks/<main-tag>.json with the main tag's parents, the links between all
the other tags the cards use (up to the top, so the tag graph comes back the same), and every card's question, answer,
other tags, notes, info link, image credit and images. Images are downloaded into media/exported/<deck>/ and
referenced relative to the deck file. Glossary entries go into every deck whose questions use them (as the quiz
matches them). Review progress, players and stats are not exported (they stay per machine).

Existing deck files are left alone unless you pass --force. A fresh database loads every deck in decks/ on its
first start (and import_deck.py can load them into an existing one); cards already there are skipped.

Usage (API running):
    python3 scripts/export_decks.py                         # every main tag
    python3 scripts/export_decks.py --tag "People in history" --tag "Flags of the world"
    python3 scripts/export_decks.py --dry-run               # only show what would be written
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path
from urllib.request import urlopen

from flashcards_api import Api

ROOT = Path(__file__).resolve().parent.parent


def slug(text):
    s = re.sub(r"[^\w]+", "-", text.lower(), flags=re.UNICODE).strip("-")
    return s or "untitled"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--api", default="http://localhost:5072")
    parser.add_argument("--out", type=Path, default=ROOT / "decks", help="folder for the deck files")
    parser.add_argument("--media", type=Path, default=ROOT / "media" / "exported", help="folder for the images")
    parser.add_argument("--tag", action="append", default=[], help="only this main tag (repeatable)")
    parser.add_argument("--force", action="store_true", help="overwrite deck files that already exist")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()
    api = Api(args.api)

    tags = api.tags()
    by_id = {t["id"]: t for t in tags}
    by_name = {t["name"].lower(): t for t in tags}
    cards = api.cards()
    glossary = api.glossary()

    decks = {}
    for card in cards:
        main_tag = card["tags"][0] if card.get("tags") else "Untagged"
        decks.setdefault(main_tag, []).append(card)
    wanted = {t.lower() for t in args.tag}
    if wanted:
        decks = {k: v for k, v in decks.items() if k.lower() in wanted}
        missing = wanted - {k.lower() for k in decks}
        if missing:
            print(f"No cards with main tag: {', '.join(sorted(missing))}")

    args.out.mkdir(parents=True, exist_ok=True)
    written = skipped = 0
    for main_tag, deck_cards in sorted(decks.items(), key=lambda kv: kv[0].lower()):
        path = args.out / f"{slug(main_tag)}.json"
        if path.exists() and not args.force:
            print(f"  = {path.name} exists, skipped (--force to overwrite)")
            skipped += 1
            continue
        deck = build_deck(main_tag, deck_cards, by_id, by_name, api, path.parent, args.media / slug(main_tag), args.dry_run)
        used = terms_used(deck_cards, glossary)
        if used:
            deck["glossary"] = used
        images = sum(1 for c in deck["cards"] if c.get("image"))
        print(f"  + {path.name}: {len(deck['cards'])} cards, {images} with images")
        if not args.dry_run:
            path.write_text(json.dumps(deck, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        written += 1
    print(f"{'Would write' if args.dry_run else 'Wrote'} {written} deck(s), skipped {skipped}. "
          f"Not exported: review progress, players, stats.")


def build_deck(main_tag, cards, by_id, by_name, api, deck_dir, media_dir, dry_run):
    main = by_name.get(main_tag.lower())
    deck = {"tag": main_tag}
    if main and main["parentIds"]:
        deck["parents"] = [by_id[p]["name"] for p in main["parentIds"] if p in by_id]

    # Links for every tag the cards use and everything above them, so the graph is rebuilt the same way.
    # (The main tag's own parents are already in "parents".)
    links, done = {}, set()
    todo = [t for c in cards for t in c.get("tags", [])]
    while todo:
        tag = by_name.get(todo.pop().lower())
        if not tag or tag["id"] in done:
            continue
        done.add(tag["id"])
        parents = [by_id[p]["name"] for p in tag["parentIds"] if p in by_id]
        if parents and tag["name"].lower() != main_tag.lower():
            links[tag["name"]] = parents
        todo += parents
    if links:
        deck["links"] = dict(sorted(links.items(), key=lambda kv: kv[0].lower()))

    used_names = set()
    deck["cards"] = []
    for card in cards:
        out = {"question": card["question"], "answer": card["answer"]}
        if len(card.get("tags", [])) > 1:
            out["tags"] = card["tags"][1:]
        if card.get("notes"):
            out["notes"] = card["notes"]
        if card.get("infoUrl"):
            out["infoUrl"] = card["infoUrl"]
        images = [p for p in [card.get("imagePath"), *(card.get("moreImagePaths") or [])] if p]
        saved = [save_image(api, p, media_dir, slug(card["answer"]), used_names, deck_dir, dry_run) for p in images]
        if saved:
            out["image"] = saved[0]
            if saved[1:]:
                out["moreImages"] = saved[1:]
        if card.get("imageCredit"):
            out["imageCredit"] = card["imageCredit"]
        deck["cards"].append(out)
    return deck


def terms_used(cards, glossary):
    """The glossary entries whose term or an alias appears in a question: whole word, ignoring case, plural "s" ok."""
    questions = [c.get("question") or "" for c in cards]
    used = []
    for g in sorted(glossary, key=lambda g: g["term"].lower()):
        names = [n for n in [g["term"], *(g.get("aliases") or [])] if n.strip()]
        pattern = re.compile(r"(?<!\w)(?:" + "|".join(re.escape(n.strip()) for n in names) + r")s?(?!\w)", re.IGNORECASE)
        if any(pattern.search(q) for q in questions):
            entry = {"term": g["term"]}
            if g.get("aliases"):
                entry["aliases"] = g["aliases"]
            entry["definition"] = g["definition"]
            if g.get("infoUrl"):
                entry["infoUrl"] = g["infoUrl"]
            used.append(entry)
    return used


def save_image(api, image_path, media_dir, base, used_names, deck_dir, dry_run):
    """Downloads an /api/images/... file to media_dir; returns its path relative to the deck folder."""
    ext = os.path.splitext(image_path)[1].lower() or ".png"
    name, n = f"{base}{ext}", 2
    while name in used_names:
        name, n = f"{base}-{n}{ext}", n + 1
    used_names.add(name)
    target = media_dir / name
    if not dry_run:
        media_dir.mkdir(parents=True, exist_ok=True)
        with urlopen(api.base + image_path) as res:
            target.write_bytes(res.read())
    return Path(os.path.relpath(target, deck_dir)).as_posix()


if __name__ == "__main__":
    sys.exit(main())
