# Flashcards

A general-purpose learning app. Each card has a question (text or an image) and a hidden answer — e.g. a bird photo and its species name. Cards carry free-form tags, and tags sit under broader tags — a tag can have several parents (Dacia under Cars and under Made in Romania; Cars under Vehicles). Quiz yourself on any tag and you get every card below it, or combine tags (all of them / any of them). Spaced repetition decides what to review each day.

Stack: Angular + Tailwind (`/web`), ASP.NET Core Web API (`/api`), SQLite.

## Run it locally

Requirements: .NET 10 SDK (on Arch also `aspnet-targeting-pack`), Node.js.

Two terminals:

```
cd api && dotnet run     # API on http://localhost:5072 (creates api/flashcards.db on first run)
cd web && npm start      # web app on http://localhost:4200
```

Open http://localhost:4200. First time in `web/`, run `npm install`.

The first start with an empty database fills it from the deck files in `decks/` (all of them except the example),
so every machine starts with the same cards. A database that already has cards is left alone.

## Your cards on every machine

Cards live in each machine's own `api/flashcards.db` and uploaded images in `api/uploads/`. Neither is in git, so
cards you make in the app stay on your machine until you export them:

```
cd api && dotnet run                        # the API must be running (and up to date, so tags exist)
python3 scripts/export_decks.py             # writes decks/<main tag>.json + images in media/exported/
git add decks media/exported && git commit -m "decks: my cards" && git push
```

On another machine, after `git pull`:
- **fresh database** (delete `api/flashcards.db`, or a new clone): just start the API; it loads every deck.
  This also resets review progress, players and stats on that machine.
- **keep your database**: `python3 scripts/import_deck.py decks/<deck>.json …` adds the cards you don't have yet.

Only cards travel this way. Review schedules, players and stats stay per machine (sharing those live would need a
hosted database). `export_decks.py` keeps deck files that already exist unless you pass `--force`; `--tag "…"`
exports only some decks.

## Database changes

```
cd api
dotnet tool restore                          # once, installs dotnet-ef
dotnet ef migrations add <Name>              # after changing an entity
```

Migrations are applied automatically when the API starts.

## Tests

```
cd api.Tests && dotnet test           # API (SM-2 scheduler)
cd web && npx ng test --watch=false   # web app
```

## Tags

- Give each card its most specific tags (e.g. `Dacia`); the first one is its **main tag**, used to give every deck
  an equal share when a session mixes several.
- On the **Tags** page, put tags under broader ones. A tag can have several parents; loops are refused.
  "Insert above" puts a new tag between a parent and a child (Vehicles → **Cars** → Dacia) without touching cards.
  Deleting a tag moves its children up to its parents.
- Studying a tag includes every tag below it, through any parent: `/quiz?tag=Vehicles` has the Dacia cards.
  Several tags: `/quiz?tag=Cars&tag=Made in Romania` needs both (Romanian cars), add `&match=any` for either.
- API: `GET /api/cards?tag=…&tag=…&match=any`, `GET /api/quiz/due?tag=…`, `GET/POST/PUT/DELETE /api/tags`.

## Import a folder of images

One sub-folder per answer (`<folder>/<Answer>/<image>`). With the API running:

```
python3 scripts/import_folder.py <folder> "<Tag>" [--parent "<Broader tag>"] [--tag "<Extra tag>"]
```

Each image becomes a "Who is this?" card whose answer is the sub-folder name. Safe to re-run.

## Starter decks

A fresh install seeds itself: when the API starts with an empty database (no cards, no tags) it imports every
`decks/*.json` (Famous people with portraits, IT administration: Windows storage + FSLogix, countries, flags,
history facts). It never runs again once the database has cards or tags. Turn it off with `Seed:Enabled=false`.

To add them to an existing database instead — four decks of 20 cards, tagged into one graph (continents under Geography, eras under History):

```
python3 scripts/import_deck.py decks/countries.json decks/flags.json decks/history-facts.json decks/famous-people.json
```

Then study e.g. `Europe` (countries, flags and history facts), `Romania`, `20th century` or `Women in history`.

**Azure Virtual Desktop** (`decks/avd.json`, 34 cards) covers architecture, host pools, access, clients, profiles and
scaling. **AVD connectivity** (`decks/avd-connectivity.json`, 68 cards) sits under it, so studying
`Azure Virtual Desktop` includes it: connection flow (Entra ID, feed, Azure Front Door, gateway, broker, reverse
connect), DS Shortpath (UDP, STUN/TURN/ICE, ports and ranges), required endpoints, proxies, Private Link and
troubleshooting. Each topic has its own tag (e.g. `DS Shortpath (UDP)`), and every card links to the Microsoft Learn
page it comes from. Facts checked against Microsoft Learn in December 2026 (RDP is now branded Direct Stream).

## Glossary (terms in questions)

Terms from the glossary are underlined in quiz questions; tap one for a short definition and a "Read more" link.
Opening one **before** answering counts as a hint: a right answer then suggests *Hard* instead of *Good*, and the
answer is saved with `hinted`. After answering, definitions are free. Edit terms on the **Glossary** page.

Deck files carry definitions in a `"glossary"` list (`term`, optional `aliases`, `definition`, optional `infoUrl`);
the AVD decks have one. An empty glossary is filled from the deck files when the API starts, also in a database that
already has cards. `import_deck.py` adds terms that are missing (never overwriting your edits), and
`export_decks.py` writes each deck the terms its questions use.

## Import a JSON deck

```
python3 scripts/import_deck.py decks/<deck>.json [more decks…]
```

Format: `{ "tag": "...", "parents": ["..."], "links": { "Europe": ["Geography"] }, "cards": [{ "question": "...",
"answer": "...", "tags": ["..."], "notes": ["..."], "infoUrl": "...", "image": "../media/…" }] }` — everything but
`tag`, `question` and `answer` is optional; images are relative to the deck file. Older decks with `"category"` /
`"parent"` still work. See `decks/*.json`. Safe to re-run.

## Import portraits from Wikimedia (curated presets)

```
python3 scripts/import_wikimedia.py us-presidents --parent "People in history"
python3 scripts/import_wikimedia.py nobel-physics --parent "People in history"
python3 scripts/import_wikimedia.py famous-romanians --parent "People in history"

# celebrities
python3 scripts/import_wikimedia.py oscar-best-actor --parent "Celebrities"
python3 scripts/import_wikimedia.py oscar-best-actress --parent "Celebrities"
python3 scripts/import_wikimedia.py ballon-dor --parent "Celebrities"
python3 scripts/import_wikimedia.py f1-champions --parent "Celebrities"
python3 scripts/import_wikimedia.py grammy-album --parent "Celebrities"
```

Images come from Wikimedia Commons with author/license stored as the card's image credit
(shown in the quiz). Cached in `media/wikimedia/` (not in git). Safe to re-run.

## Online matches on your local network

Play an online match from two devices on the same Wi-Fi (phone, laptop, ...):

```
cd api && dotnet run          # API stays on localhost
cd web && npm run start:lan   # web app reachable from other devices on port 4200
```

1. Find this computer's address on the network, e.g. `ip -4 addr` (Linux) or `ipconfig` (Windows) → `192.168.1.23`.
2. On the other device open `http://192.168.1.23:4200/online`. If it doesn't load, allow port 4200 in the firewall.
3. One player hosts (tags, number of cards) and shares the 6-letter code; the other joins with it.
4. Each room has a chat (lobby, during the match and on the results). It keeps the last 50 messages in memory;
   they're gone when the room closes.

Only the web dev server is opened to the network; it forwards API and match traffic to the API on this computer.
There are no logins, so don't expose it to the internet as-is.
