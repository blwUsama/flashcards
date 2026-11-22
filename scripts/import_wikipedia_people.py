#!/usr/bin/env python3
"""
Import well-known people from a list of Wikipedia page titles as "Who is this?" image cards.

For each title: the page's lead image via Wikipedia's page-summary API, kept only if the file is on Wikimedia
Commons with a license (so it's freely reusable) — author and license go in the card's image credit. The card also
gets the Wikipedia link and the page's one-line description (Wikidata, public domain) as a note.
Skips people already in the category; stops at --limit cards.

Usage (API running):
    python3 scripts/import_wikipedia_people.py decks/famous-people.txt "Celebrities" --parent "People in history" --limit 40
"""
import argparse
import html
import json
import re
import sys
import time
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

# Wikimedia asks automated clients for a contact; set FLASHCARDS_CONTACT yourself (e.g. a URL or email) to add one.
_CONTACT = __import__("os").environ.get("FLASHCARDS_CONTACT", "").strip()
USER_AGENT = "flashcards-importer/0.1 (local learning app" + (f"; {_CONTACT}" if _CONTACT else "") + ")"


class RateLimited(Exception):
    pass


def fetch(url, accept="application/json"):
    """GET with Wikimedia's rate limits respected: short waits are honoured, long ones stop the import."""
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=60) as res:
                return res.read()
        except HTTPError as e:
            if e.code != 429:
                raise
            wait = int(e.headers.get("Retry-After") or 30)
            if wait > 120 or attempt == 2:
                raise RateLimited(f"Wikimedia is rate-limiting this client (try again in about {max(1, round(wait / 60))} min).")
            time.sleep(wait)


def get_json(url):
    return json.loads(fetch(url))


def api(method, url, body=None, content_type="application/json"):
    data = json.dumps(body).encode() if isinstance(body, (dict, list)) else body
    req = Request(url, data=data, method=method, headers={"Content-Type": content_type} if body is not None else {})
    with urlopen(req) as res:
        return json.loads(res.read() or "null")


def summary(title):
    try:
        return get_json("https://en.wikipedia.org/api/rest_v1/page/summary/" + quote(title.replace(" ", "_"), safe=""))
    except HTTPError:
        return None


def commons_file(image_url):
    """(thumb_url, credit) if the image is a licensed Wikimedia Commons file, else None."""
    if "/wikipedia/commons/" not in image_url:
        return None  # e.g. a non-free image hosted on English Wikipedia only
    name = image_url.split("/")[-1]
    if re.match(r"^\d+px-", name):  # thumbnail URL: the original name is the folder before it
        name = image_url.split("/")[-2]
    data = get_json("https://commons.wikimedia.org/w/api.php?" + urlencode({
        "action": "query", "titles": "File:" + re.sub(r"%([0-9A-Fa-f]{2})", lambda m: bytes.fromhex(m.group(1)).decode("latin-1"), name),
        "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": "400", "format": "json"}))
    page = next(iter(data["query"]["pages"].values()))
    if "imageinfo" not in page:
        return None
    info = page["imageinfo"][0]
    meta = info.get("extmetadata", {})
    clean = lambda k: html.unescape(re.sub(r"<[^>]+>", "", meta.get(k, {}).get("value", ""))).strip()
    license_name = clean("LicenseShortName")
    if not license_name:
        return None
    author = re.sub(r"\s+", " ", clean("Artist")) or "Unknown author"
    return info.get("thumburl") or info["url"], f"Photo: {author[:120]}, {license_name}, via Wikimedia Commons ({info['descriptionshorturl']})"


def upload(api_base, data: bytes, filename: str):
    boundary = uuid.uuid4().hex
    ctype = "image/png" if filename.lower().endswith(".png") else "image/jpeg"
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {ctype}\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
    return api("POST", f"{api_base}/api/images", body, f"multipart/form-data; boundary={boundary}")["path"]


def ensure_category(api_base, name, parent_id):
    for c in api("GET", f"{api_base}/api/categories"):
        if c["name"].lower() == name.lower() and c["parentId"] == parent_id:
            return c
    print(f"Created category: {name}")
    return api("POST", f"{api_base}/api/categories", {"name": name, "parentId": parent_id})


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("names", type=Path)
    parser.add_argument("category")
    parser.add_argument("--parent")
    parser.add_argument("--limit", type=int, default=40)
    parser.add_argument("--api", default="http://localhost:5072")
    args = parser.parse_args()
    base = args.api.rstrip("/")

    titles = [l.strip() for l in args.names.read_text(encoding="utf-8").splitlines() if l.strip() and not l.startswith("#")]
    parent_id = ensure_category(base, args.parent, None)["id"] if args.parent else None
    category = ensure_category(base, args.category, parent_id)
    existing = {c["answer"].lower() for c in api("GET", f"{base}/api/cards?categoryId={category['id']}")}

    added, skipped = 0, []
    for title in titles:
        if added + len(existing) >= args.limit and added >= args.limit - len(existing):
            break
        if title.lower() in existing:
            continue
        try:
            s = summary(title)
            image = (s or {}).get("originalimage", {}).get("source") or (s or {}).get("thumbnail", {}).get("source")
            found = commons_file(image) if image else None
        except RateLimited as e:
            print(e)
            break
        if not s or not found:
            skipped.append(title)
            continue
        thumb, credit = found
        try:
            data = fetch(thumb, accept="image/*")
        except RateLimited as e:
            print(e)
            break
        path = upload(base, data, re.sub(r"[^\w.-]", "_", title) + (".png" if thumb.lower().endswith(".png") else ".jpg"))
        desc = s.get("description")
        api("POST", f"{base}/api/cards", {
            "question": "Who is this?", "answer": title, "imagePath": path, "imageCredit": credit,
            "categoryId": category["id"], "infoUrl": s["content_urls"]["desktop"]["page"],
            "notes": [desc[0].upper() + desc[1:]] if desc else [],
        })
        added += 1
        print(f"  + {title}")
        time.sleep(0.3)
    print(f"{category['name']}: {added} added. No free photo for: {', '.join(skipped) or 'none'}")


if __name__ == "__main__":
    sys.exit(main())
