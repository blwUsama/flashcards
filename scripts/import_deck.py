#!/usr/bin/env python3
"""
Import a JSON deck of cards.

Deck format (decks/*.json):
    {
      "tag": "Capitals",                     # main tag of every card ("category" works too, from older decks)
      "parents": ["Geography"],              # optional: put the main tag under these ("parent": "..." works too)
      "tags": ["Quiz night"],                # optional: extra tags on every card
      "links": {"Europe": ["Geography"]},    # optional: more tag links (tag -> its parents)
      "cards": [
        { "question": "...", "answer": "...",
          "tags": ["Europe"],                # optional, per card
          "notes": ["..."], "infoUrl": "https://...",    # optional
          "image": "../media/flags/France/flag.png",     # optional: a local image, relative to the deck file
          "moreImages": ["../media/..."],                # optional: extra images, same rule
          "imageCredit": "Author, license" },            # optional
        ...
      ],
      "glossary": [                          # optional: short definitions of terms the questions use
        { "term": "Host pool", "aliases": ["host pools"],      # aliases: other spellings (optional)
          "definition": "...", "infoUrl": "https://..." },     # infoUrl optional
        ...
      ]
    }

A card needs an answer and a question, an image, or both. Tags are created as needed. Answers can list alternatives with "/" or "(...)" — the quiz accepts any of them.
Re-running is safe: cards with the same question and answer already under the main tag are skipped, and so are
glossary terms already in the glossary (so definitions edited in the app are kept).

Usage (API running):
    python3 scripts/import_deck.py decks/countries.json [--api http://localhost:5072]
"""
import argparse
import json
import sys
from pathlib import Path

from flashcards_api import Api


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("deck", type=Path, nargs="+")
    parser.add_argument("--api", default="http://localhost:5072")
    args = parser.parse_args()
    api = Api(args.api)
    for path in args.deck:
        import_deck(api, path)


def import_deck(api, path):
    deck = json.loads(path.read_text(encoding="utf-8"))
    main_tag = deck.get("tag") or deck.get("category")
    cards = deck.get("cards") or []
    if not main_tag or not all(c.get("answer") and (c.get("question") or c.get("image")) for c in cards):
        sys.exit(f"{path}: a deck needs a \"tag\" and cards with an \"answer\" and a \"question\" or \"image\".")
    images = [i for c in cards for i in [c.get("image"), *c.get("moreImages", [])] if i]
    missing = [i for i in images if not (path.parent / i).is_file()]
    if missing:
        sys.exit(f"{path}: images not found (paths are relative to the deck file): {', '.join(missing)}")

    parents = deck.get("parents") or ([deck["parent"]] if deck.get("parent") else [])
    api.ensure_tag(main_tag, parents)
    api.link_tags(deck.get("links"))
    key = lambda c: ((c.get("question") or "").strip().lower(), c["answer"].strip().lower())
    existing = {key(c) for c in api.cards([main_tag])}

    added = 0
    for card in cards:
        if key(card) in existing:
            continue
        tags = [main_tag] + [t for t in deck.get("tags", []) + card.get("tags", []) if t.lower() != main_tag.lower()]
        upload = lambda rel: api.upload((path.parent / rel).read_bytes(), Path(rel).name)
        api.create_card({
            "question": card.get("question", ""), "answer": card["answer"], "tags": tags,
            "notes": card.get("notes", []), "infoUrl": card.get("infoUrl"),
            "imagePath": upload(card["image"]) if card.get("image") else None,
            "moreImagePaths": [upload(m) for m in card.get("moreImages", [])],
            "imageCredit": card.get("imageCredit"),
        })
        added += 1
    terms = api.add_glossary(deck.get("glossary"))
    print(f"{main_tag}: {added} added, {len(cards) - added} already there"
          + (f"; {terms} glossary term(s) added." if deck.get("glossary") else "."))


if __name__ == "__main__":
    main()
