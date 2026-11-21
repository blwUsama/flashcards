#!/usr/bin/env python3
"""
Import a folder of images as flashcards in one category.

Expected layout (one sub-folder per answer):

    <folder>/
      Albert Einstein/Albert Einstein.jpg
      Isaac Newton/whatever.png
      ...

Each image becomes an image card: question = --question (default "Who is this?"),
answer = the sub-folder name. The category is created if it doesn't exist.
Re-running is safe: cards whose answer already exists in the category are skipped.

Usage (the API must be running):
    python3 scripts/import_folder.py media/10-people "People in history"
    python3 scripts/import_folder.py <folder> <category> --api http://localhost:5072
"""
import argparse
import json
import mimetypes
import sys
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

IMAGE_TYPES = {".jpg", ".jpeg", ".png", ".gif", ".webp"}


def call(method, url, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None and not isinstance(body, bytes) else body
    headers = headers or ({"Content-Type": "application/json"} if body is not None else {})
    try:
        with urlopen(Request(url, data=data, method=method, headers=headers)) as res:
            return json.loads(res.read() or "null")
    except HTTPError as e:
        sys.exit(f"{method} {url} failed ({e.code}): {e.read().decode(errors='replace')}")


def upload(api, image: Path):
    boundary = uuid.uuid4().hex
    content_type = mimetypes.guess_type(image.name)[0] or "application/octet-stream"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{image.name}"\r\n'
        f"Content-Type: {content_type}\r\n\r\n"
    ).encode() + image.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    res = call("POST", f"{api}/api/images", body, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
    return res["path"]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("folder", type=Path)
    parser.add_argument("category")
    parser.add_argument("--api", default="http://localhost:5072")
    parser.add_argument("--question", default="Who is this?")
    args = parser.parse_args()
    api = args.api.rstrip("/")

    if not args.folder.is_dir():
        sys.exit(f"Not a folder: {args.folder}")

    categories = call("GET", f"{api}/api/categories")
    category = next((c for c in categories if c["name"].lower() == args.category.lower()), None)
    if category is None:
        category = call("POST", f"{api}/api/categories", {"name": args.category})
        print(f"Created category: {category['name']}")
    existing = {c["answer"].lower() for c in call("GET", f"{api}/api/cards?categoryId={category['id']}")}

    added = skipped = 0
    for sub in sorted(p for p in args.folder.iterdir() if p.is_dir()):
        images = sorted(p for p in sub.iterdir() if p.suffix.lower() in IMAGE_TYPES)
        if not images:
            print(f"  no image in {sub.name}/, skipped")
            continue
        if sub.name.lower() in existing:
            skipped += 1
            continue
        path = upload(api, images[0])
        call("POST", f"{api}/api/cards", {
            "question": args.question, "answer": sub.name, "imagePath": path, "categoryId": category["id"],
        })
        print(f"  + {sub.name}")
        added += 1

    print(f"{category['name']}: {added} added, {skipped} already there.")


if __name__ == "__main__":
    main()
