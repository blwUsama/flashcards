#!/usr/bin/env python3
"""
Import a JSON deck of text cards.

Deck format (decks/*.json):
    {
      "category": "FSLogix",
      "parent": "IT administration",          # optional: nest under this category (created if missing)
      "cards": [
        { "question": "...", "answer": "..." },
        ...
      ]
    }

Answers can list alternatives with "/" or "(...)" — the quiz accepts any of them.
Re-running is safe: cards with the same question already in the category are skipped.

Usage (API running):
    python3 scripts/import_deck.py decks/fslogix.json [--api http://localhost:5072]
"""
import argparse
import json
import sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def call(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    try:
        with urlopen(Request(url, data=data, method=method, headers=headers)) as res:
            return json.loads(res.read() or "null")
    except HTTPError as e:
        sys.exit(f"{method} {url} failed ({e.code}): {e.read().decode(errors='replace')}")


def ensure_category(api, name, parent_id):
    for c in call("GET", f"{api}/api/categories"):
        if c["name"].lower() == name.lower() and c["parentId"] == parent_id:
            return c
    created = call("POST", f"{api}/api/categories", {"name": name, "parentId": parent_id})
    print(f"Created category: {name}")
    return created


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("deck", type=Path)
    parser.add_argument("--api", default="http://localhost:5072")
    args = parser.parse_args()
    api = args.api.rstrip("/")

    deck = json.loads(args.deck.read_text(encoding="utf-8"))
    cards = deck.get("cards") or []
    if not deck.get("category") or not all(c.get("question") and c.get("answer") for c in cards):
        sys.exit("Deck needs a \"category\" and cards with \"question\" and \"answer\".")

    parent_id = ensure_category(api, deck["parent"], None)["id"] if deck.get("parent") else None
    category = ensure_category(api, deck["category"], parent_id)
    existing = {c["question"].strip().lower() for c in call("GET", f"{api}/api/cards?categoryId={category['id']}")}

    added = 0
    for card in cards:
        if card["question"].strip().lower() in existing:
            continue
        call("POST", f"{api}/api/cards",
             {"question": card["question"], "answer": card["answer"], "categoryId": category["id"]})
        added += 1
    print(f"{category['name']}: {added} added, {len(cards) - added} already there.")


if __name__ == "__main__":
    main()
