"""
Small client for the Flashcards API, shared by the import scripts (standard library only).

    from flashcards_api import Api
    api = Api("http://localhost:5072")
    tag = api.ensure_tag("Capitals", parents=["Geography"])
    api.create_card({"question": "...", "answer": "...", "tags": ["Capitals", "Europe"]})
"""
import json
import sys
import uuid
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class Api:
    def __init__(self, base="http://localhost:5072"):
        self.base = base.rstrip("/")

    def call(self, method, path, body=None, content_type=None):
        """JSON in and out; exits with the API's message on an HTTP error."""
        data = body if isinstance(body, bytes) else (json.dumps(body).encode() if body is not None else None)
        headers = {"Content-Type": content_type or "application/json"} if body is not None else {}
        url = self.base + path
        try:
            with urlopen(Request(url, data=data, method=method, headers=headers)) as res:
                return json.loads(res.read() or "null")
        except HTTPError as e:
            sys.exit(f"{method} {url} failed ({e.code}): {e.read().decode(errors='replace')}")

    # ---- tags ----

    def tags(self):
        return self.call("GET", "/api/tags")

    def ensure_tag(self, name, parents=()):
        """The tag with this name (created if missing), with these parents added (also created if missing).
        Existing parents are kept, so a tag can collect several (Dacia under Cars and Made in Romania)."""
        parent_ids = [self.ensure_tag(p)["id"] for p in parents]
        by_name = {t["name"].lower(): t for t in self.tags()}
        tag = by_name.get(name.strip().lower())
        if tag is None:
            print(f"Created tag: {name}" + (f" (under {', '.join(parents)})" if parents else ""))
            return self.call("POST", "/api/tags", {"name": name, "parentIds": parent_ids})
        missing = [p for p in parent_ids if p not in tag["parentIds"]]
        if missing:
            tag = self.call("PUT", f"/api/tags/{tag['id']}", {"parentIds": tag["parentIds"] + missing})
        return tag

    def link_tags(self, links):
        """{"Capitals": ["Geography"], ...}: put each tag under those parents (creating tags as needed)."""
        for name, parents in (links or {}).items():
            self.ensure_tag(name, parents if isinstance(parents, list) else [parents])

    # ---- cards ----

    def cards(self, tags=(), match="all"):
        """Cards under these tags (each including the tags below it)."""
        params = [("tag", t) for t in tags] + ([("match", "any")] if match == "any" and tags else [])
        return self.call("GET", "/api/cards" + (f"?{urlencode(params)}" if params else ""))

    def create_card(self, card):
        return self.call("POST", "/api/cards", card)

    def update_card(self, card_id, card):
        return self.call("PUT", f"/api/cards/{card_id}", card)

    # ---- glossary ----

    def glossary(self):
        return self.call("GET", "/api/glossary")

    def add_glossary(self, entries):
        """Adds the entries whose term isn't in the glossary yet (existing ones, maybe edited in the app, are kept).
        Returns how many were added."""
        known = {g["term"].lower() for g in self.glossary()}
        added = 0
        for entry in entries or []:
            name = (entry.get("term") or "").strip()
            if not name or name.lower() in known:
                continue
            self.call("POST", "/api/glossary", {
                "term": name, "definition": entry.get("definition", ""),
                "aliases": entry.get("aliases", []), "infoUrl": entry.get("infoUrl"),
            })
            known.add(name.lower())
            added += 1
        return added

    def upload(self, data: bytes, filename: str):
        """Uploads image bytes; returns the image path to put on a card."""
        boundary = uuid.uuid4().hex
        ext = filename.lower().rsplit(".", 1)[-1]
        ctype = {"png": "image/png", "gif": "image/gif", "webp": "image/webp"}.get(ext, "image/jpeg")
        body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n"
                f"Content-Type: {ctype}\r\n\r\n").encode() + data + f"\r\n--{boundary}--\r\n".encode()
        return self.call("POST", "/api/images", body, f"multipart/form-data; boundary={boundary}")["path"]
