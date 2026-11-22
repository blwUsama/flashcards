# Roadmap

Small commits, each one builds and runs. Numbers are roadmap steps, not git commit counts
(a few extra fix/notes commits happened along the way). ✅ = done.

## Done

**Phase 0 — Scaffolding** ✅ (1–7) repo, Angular + Tailwind, .NET API, EF Core + SQLite, run instructions.

**Phase 1 — Cards** ✅ (8–14) Card entity, CRUD API, card list / add / edit / delete in the web app.

**Phase 2 — Quiz** ✅ (15–17) question → reveal → next, sessions of up to 10 cards, done screen.

**Phase 3 — Spaced repetition (SM-2)** ✅ (18–24) review fields, pure `Sm2` scheduler + tests,
`GET /api/quiz/due`, `POST /api/cards/{id}/review`, Forgot/Hard/Good/Easy, due count on home.

**Phase 4 — Images** ✅ (25–28) image upload, `ImagePath` on cards, picker in forms, images in list and quiz.

**Phase 5 — Categories** ✅ (29–34) Category entity (adjacency list), CRUD API, category on cards,
picker in forms, study a category from home, `scripts/import_folder.py`.

**Phase 6 — Nested categories** (35–38 ✅) `CategoryTree` subtree helper + tests, parent with cycle
checks, filters and counts include subcategories, tree on home and in pickers.
Plus ✅ practice mode (every card, unrated) and "Retake these cards".

## Phase 7 — Players, right/wrong, scoreboard, stats ✅

39. `docs: ROADMAP.md` ✅ — this file
40. `add Player entity + API` ✅ — players list / create / delete
41. `add Attempt entity + API` ✅ — every answer: player, card, right/wrong, mode, game
42. `web: answer matcher + tests` ✅ — forgiving comparison (case, accents, typos, alternatives),
    numbers must match exactly
43. `web: right/wrong prompt` ✅ — type the answer → ✓ Right / ✗ Wrong, "count as right" override;
    in study mode the rating follows
44. `web: players page + who's playing` ✅ — add/remove players; pick 1 or 2 players before a session
45. `add Game entity + API` ✅ — a session with its players; attempts belong to a game
46. `web: 2-player mode` ✅ — alternating turns, live scoreboard, winner screen
47. `API: player stats + head-to-head` ✅ — accuracy, streaks, per category, last 7 days, hardest cards,
    wins/losses
48. `web: stats page` ✅ — per player and head-to-head

**Done when:** you and a co-owner can play a category against each other and compare stats.

Note: the review schedule is shared (one per card). 2-player games work in study and practice mode;
in study mode the turn player's rating updates the card's schedule (per-player schedules are under Later).

## Phase 8 — Decks & data ✅

49. `decks: JSON deck format + importer` ✅ — `decks/*.json` → categories + text cards
50. `decks: Windows storage + FSLogix` ✅ — two text decks under an "IT administration" parent
51. `add ImageCredit to Card` ✅ — author/license for freely licensed images, shown in the app
52. `scripts: Wikimedia portrait importer` ✅ — curated Wikidata presets (e.g. US presidents,
    Nobel physics laureates, famous Romanians), images + credits from Wikimedia Commons

**Done when:** new decks can be added from a file or a preset in one command.

## Phase 9 — From todo.txt ✅

53. `fix: changing player keeps your answer` ✅ — no restart; new game/score from the current card
54. `web: category picker on the quiz page` ✅
55. `add InfoUrl to Card` ✅ — "More info" link with the answer
56. `add notes to cards` ✅ — several notes per card, any length, shown with the answer
57. `add more images per card` ✅ — switch with arrows/dots, or cycle automatically
58. `web: swipe controls` ✅ — Tinder/TikTok style: right = right, left = wrong, up = next (+ arrow keys)
59. `web: English / Romanian` ✅ — language switch in the header

Already covered: 2-player guessing + scoreboard (46), turns decided from the players (46).

## Phase 10 — Online real-time matches ✅

Two devices, one match: a 6-letter code to join, live card / turn / scoreboard on both screens.

60. `docs: Phase 10 plan` ✅ — this section
61. `API: answer canonicalization + matcher + tests` ✅ — NFKC, accents, number words (EN/RO), ordinals,
    leading articles, light lemmatization (plurals, Romanian articles), word order, typos, alternatives
61b. `API: POST /api/cards/{id}/check` ✅ — judge a guess on the server, returns right/wrong and why
61c. `web: quiz checks answers on the server` ✅ — one matcher for every mode (the TypeScript copy goes)
62. `API: SignalR match hub` ✅ — real-time endpoint `/hubs/match`, proxied with WebSockets in dev
63. `API: match rooms` ✅ — create (code), join, leave, live lobby state; kept in memory
64. `API: match play` ✅ — server deals the cards, only the turn player answers, server checks, reveals to both,
    records attempts and the game result
65. `web: SignalR client` ✅ — `@microsoft/signalr`, a MatchClient service
66. `web: online lobby` ✅ — create a match (category, number of cards, your player) or join with a code
67. `web: online match screen` ✅ — same card on both screens, turn indicator, live scoreboard, winner
68. `docs: play on your local network` ✅ — run both apps so other devices on the Wi-Fi can join

**Done when:** you and your co-owner can play one match from two devices on the same network.

69b. `online: chat in each room` ✅ — SendChat on the hub, last 50 messages in the room state, chat panel

Later: play over the internet (hosting or a tunnel, plus logins), reconnecting after a dropped connection,
"both answer the same card" buzzer mode.

## Phase 11 — Tags instead of categories ✅

Free-form tags; tags under broader tags, several parents allowed (a graph, not a tree).

69. `API: tag graph + migration from categories` ✅ — Tag, TagParent (narrower → broader), CardTag (ordered);
    TagGraph descendants/ancestors, loop check, all/any matching + tests
70. `API: tags endpoints` ✅ — list with counts, create, rename, set parents, delete (children move up)
71. `API: tags on cards` ✅ — names in order, new names become tags
72. `API: filter by tags` ✅ — `?tag=a&tag=b&match=any` on cards and due cards; games record the filter
73. `web: tags service, graph helpers, tag input` ✅
74. `web: tags on the Cards page` ✅ — input, chips, filter (all / any, untagged only)
75. `web: study and practice by tags` ✅ — quiz picker in the URL, tag outline on home
76. `online matches by tags` ✅
77. `mix sessions by main tag` ✅ — the equal share per deck uses the first tag
78. `stats per tag` ✅
79. `web: Tags page` ✅ — outline, parents, rename, delete, insert between parent and child
80. `remove categories` ✅ — migration keeps everything as tags
81. `scripts: import with tags` ✅
82. `decks: countries, flags, history facts, famous people` ✅ — 20 cards each

**Done when:** you can tag a card "Dacia" and find it when studying Vehicles, Cars or Made in Romania.

## Later

- **More translations:** cards, players and stats pages in Romanian
- **Exclude tags** in filters ("Flags but not Africa")
- **Property-based tests** (FsCheck / fast-check) for tag-graph invariants: descendants contain the tag itself,
  no link creates a loop, deleting a tag keeps every card reachable from the tags above it
- **Reset schedule** for a tag (make every card due again)
- **Multiple choice** with distractors from sibling tags, then cousins
- **Inherited settings** (a parent tag's quiz settings apply to the tags below unless overridden)
- **Per-player schedules** (spaced repetition per player instead of per card)
- Import/export (JSON/CSV), multi-user, move to Postgres
