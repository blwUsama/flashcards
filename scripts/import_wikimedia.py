#!/usr/bin/env python3
"""
Import portraits of well-known people from Wikidata + Wikimedia Commons as image cards.

Only curated presets are supported (no free-form queries):
    us-presidents       Presidents of the United States
    nobel-physics       Nobel Prize in Physics laureates (best known first)
    famous-romanians    Well-known Romanians (by number of Wikipedia articles)
    oscar-best-actor    Academy Award for Best Actor winners
    oscar-best-actress  Academy Award for Best Actress winners
    ballon-dor          Ballon d'Or winners (football)
    f1-champions        Formula One world champions
    grammy-album        Grammy Award for Album of the Year winners

Each card: question "Who is this?", answer = the person's English name, image from Wikimedia
Commons (a 400px thumbnail) and ImageCredit = author + license, as Commons licenses require.
Images are cached under media/wikimedia/<preset>/ (not in git). Re-running skips existing answers.

Usage (API running):
    python3 scripts/import_wikimedia.py us-presidents --parent "People in history" [--limit 40]

The preset's name is the cards' main tag; --parent puts it under a broader tag (repeatable).
"""
import argparse
import html
import json
import re
import sys
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

from flashcards_api import Api

# Wikimedia asks automated clients for a contact; set FLASHCARDS_CONTACT yourself (e.g. a URL or email) to add one.
_CONTACT = __import__("os").environ.get("FLASHCARDS_CONTACT", "").strip()
USER_AGENT = "flashcards-importer/0.1 (local learning app" + (f"; {_CONTACT}" if _CONTACT else "") + ")"
EXCLUDED_OCCUPATIONS = "wd:Q488111 wd:Q1286387"  # pornographic actor, erotic photography model

PERSON_FILTER = f"""
  ?person wdt:P31 wd:Q5; wdt:P18 ?image; wikibase:sitelinks ?links.
  FILTER NOT EXISTS {{ VALUES ?bad {{ {EXCLUDED_OCCUPATIONS} }} ?person wdt:P106 ?bad. }}
"""

PRESETS = {
    "us-presidents": ("US presidents", "?person wdt:P39 wd:Q11696."),
    "nobel-physics": ("Nobel laureates in Physics", "?person wdt:P166 wd:Q38104."),
    "famous-romanians": ("Famous Romanians", "?person wdt:P27 wd:Q218."),
    # Celebrities
    "oscar-best-actor": ("Oscar-winning actors", "?person wdt:P166 wd:Q103916."),
    "oscar-best-actress": ("Oscar-winning actresses", "?person wdt:P166 wd:Q103618."),
    "ballon-dor": ("Ballon d'Or winners", "?person wdt:P166 wd:Q166177."),
    "f1-champions": ("Formula One world champions", "?person wdt:P1411|wdt:P166 wd:Q1059384."),
    "grammy-album": ("Grammy Album of the Year winners", "?person wdt:P166 wd:Q904528."),
}


def get_json(url, params=None, retries=3):
    if params:
        url += "?" + urlencode(params)
    req = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    for attempt in range(retries + 1):
        try:
            with urlopen(req, timeout=60) as res:
                return json.loads(res.read())
        except HTTPError as e:
            if e.code != 429 or attempt == retries:
                raise
            wait = int(e.headers.get("Retry-After") or 60)
            if wait > 120:  # don't hang silently for many minutes
                sys.exit(f"Wikimedia is rate-limiting this client: try again in about {round(wait / 60)} minutes.")
            print(f"  (rate limited by Wikimedia, waiting {wait}s...)")
            time.sleep(wait)


def query_people(selector, limit):
    sparql = f"""
SELECT ?person ?personLabel (SAMPLE(?image) AS ?img) (MAX(?links) AS ?popularity) WHERE {{
  {selector}
  {PERSON_FILTER}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
}}
GROUP BY ?person ?personLabel
ORDER BY DESC(?popularity)
LIMIT {limit}"""
    rows = get_json("https://query.wikidata.org/sparql", {"query": sparql, "format": "json"})["results"]["bindings"]
    people = []
    for r in rows:
        name = r["personLabel"]["value"]
        if re.fullmatch(r"Q\d+", name):  # no English label
            continue
        file_name = r["img"]["value"].rsplit("/", 1)[-1]  # .../Special:FilePath/<name>
        people.append((name, file_name))
    return people


def commons_info(file_name):
    """400px thumbnail URL and a credit line (author, license) for a Commons file."""
    title = "File:" + re.sub(r"%([0-9A-Fa-f]{2})", lambda m: bytes.fromhex(m.group(1)).decode("latin-1"), file_name)
    data = get_json("https://commons.wikimedia.org/w/api.php", {
        "action": "query", "titles": title, "prop": "imageinfo", "format": "json",
        "iiprop": "url|extmetadata", "iiurlwidth": "400",
    })
    page = next(iter(data["query"]["pages"].values()))
    info = page["imageinfo"][0]
    meta = info.get("extmetadata", {})
    clean = lambda key: html.unescape(re.sub(r"<[^>]+>", "", meta.get(key, {}).get("value", ""))).strip()
    author = re.sub(r"\s+", " ", clean("Artist")) or "Unknown author"
    license_name = clean("LicenseShortName") or "see Commons"
    credit = f"Photo: {author[:120]}, {license_name}, via Wikimedia Commons ({info['descriptionshorturl']})"
    return info.get("thumburl") or info["url"], credit


def download(url, path: Path):
    if not path.exists():
        req = Request(url, headers={"User-Agent": USER_AGENT})
        with urlopen(req, timeout=60) as res:
            path.write_bytes(res.read())
    return path


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("preset", choices=sorted(PRESETS))
    parser.add_argument("--parent", action="append", default=[], help="put the tag under this tag (created if missing)")
    parser.add_argument("--limit", type=int, default=40)
    parser.add_argument("--api", default="http://localhost:5072")
    args = parser.parse_args()
    api = Api(args.api)
    tag_name, selector = PRESETS[args.preset]

    people = query_people(selector, max(1, min(args.limit, 100)))
    print(f"{len(people)} people with portraits found on Wikidata.")

    api.ensure_tag(tag_name, args.parent)
    existing = {c["answer"].lower() for c in api.cards([tag_name])}
    cache = Path("media/wikimedia") / args.preset
    cache.mkdir(parents=True, exist_ok=True)

    added = 0
    for name, file_name in people:
        if name.lower() in existing:
            continue
        try:
            thumb, credit = commons_info(file_name)
            ext = Path(thumb.split("?")[0]).suffix.lower()
            ext = ext if ext in {".jpg", ".jpeg", ".png", ".gif", ".webp"} else ".jpg"
            path = download(thumb, cache / (re.sub(r"[^\w .-]", "_", name) + ext))
        except Exception as e:  # one bad file shouldn't stop the import
            print(f"  ! {name}: {e}")
            continue
        image = api.upload(path.read_bytes(), path.name)
        api.create_card({"question": "Who is this?", "answer": name, "imagePath": image,
                         "imageCredit": credit, "tags": [tag_name]})
        print(f"  + {name}")
        added += 1
        time.sleep(0.3)  # be polite to Wikimedia
    print(f"{tag_name}: {added} added.")


if __name__ == "__main__":
    main()
