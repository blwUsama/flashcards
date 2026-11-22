#!/usr/bin/env python3
"""
Import a folder of images as flashcards with one main tag.

Expected layout (one sub-folder per answer):

    <folder>/
      Albert Einstein/Albert Einstein.jpg
      Isaac Newton/whatever.png
      ...

Each image becomes an image card: question = --question (default "Who is this?"),
answer = the sub-folder name, tags = <tag> plus any --tag. Tags are created if they don't exist;
--parent puts the main tag under another tag (repeat it for several parents).
Re-running is safe: cards whose answer already exists under the main tag are skipped.

Usage (the API must be running):
    python3 scripts/import_folder.py media/10-people "People in history" --parent History
    python3 scripts/import_folder.py <folder> <tag> [--tag extra] [--parent broader] --api http://localhost:5072
"""
import argparse
import sys
from pathlib import Path

from flashcards_api import Api

IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=Path)
    parser.add_argument("tag", help="main tag of every card")
    parser.add_argument("--tag", dest="extra", action="append", default=[], help="extra tag on every card")
    parser.add_argument("--parent", action="append", default=[], help="put the main tag under this tag")
    parser.add_argument("--api", default="http://localhost:5072")
    parser.add_argument("--question", default="Who is this?")
    args = parser.parse_args()
    api = Api(args.api)

    if not args.folder.is_dir():
        sys.exit(f"Not a folder: {args.folder}")

    api.ensure_tag(args.tag, args.parent)
    existing = {c["answer"].lower() for c in api.cards([args.tag])}

    added = skipped = 0
    for sub in sorted(p for p in args.folder.iterdir() if p.is_dir()):
        images = sorted(p for p in sub.iterdir() if p.suffix.lower() in IMAGE_TYPES)
        if not images:
            print(f"  no image in {sub.name}/, skipped")
            continue
        if sub.name.lower() in existing:
            skipped += 1
            continue
        path = api.upload(images[0].read_bytes(), images[0].name)
        api.create_card({
            "question": args.question, "answer": sub.name, "imagePath": path, "tags": [args.tag, *args.extra],
        })
        print(f"  + {sub.name}")
        added += 1

    print(f"{args.tag}: {added} added, {skipped} already there.")


if __name__ == "__main__":
    main()
