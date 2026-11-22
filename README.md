# Flashcards

A general-purpose learning app. Each card has a question (text or an image) and a hidden answer — e.g. a bird photo and its species name. Cards are organized into nested categories (Vehicles → Cars → Dacia), and you can quiz yourself at any level of the tree. Spaced repetition decides what to review each day.

Stack: Angular + Tailwind (`/web`), ASP.NET Core Web API (`/api`), SQLite.

## Run it locally

Requirements: .NET 10 SDK (on Arch also `aspnet-targeting-pack`), Node.js.

Two terminals:

```
cd api && dotnet run     # API on http://localhost:5072 (creates api/flashcards.db on first run)
cd web && npm start      # web app on http://localhost:4200
```

Open http://localhost:4200. First time in `web/`, run `npm install`.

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

## Import a folder of images

One sub-folder per answer (`<folder>/<Answer>/<image>`). With the API running:

```
python3 scripts/import_folder.py <folder> "<Category name>"
```

Each image becomes a "Who is this?" card whose answer is the sub-folder name. Safe to re-run.

## Import a JSON deck (text cards)

```
python3 scripts/import_deck.py decks/<deck>.json
```

Format: `{ "category": "...", "parent": "optional parent", "cards": [{ "question": "...", "answer": "..." }] }`.
See `decks/example.json`. Safe to re-run.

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
3. One player hosts (category, number of cards) and shares the 6-letter code; the other joins with it.

Only the web dev server is opened to the network; it forwards API and match traffic to the API on this computer.
There are no logins, so don't expose it to the internet as-is.
