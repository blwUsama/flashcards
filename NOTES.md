# Notes

## Where I left off
- Cards travel through git as deck files: an empty database seeds itself from decks/*.json on startup
  (DeckSeeder), and scripts/export_decks.py turns a machine's cards into deck files. The cards made on the night
  of 21–22 Nov exist only in that machine's api/flashcards.db until they're exported.
- Tags replaced categories (Phase 11): free-form tags on cards, a tag graph with several parents per tag,
  filters (all / any, each tag including everything below it) in the quiz, card list, online matches and stats,
  and a Tags page. Old categories were migrated into tags (same-named ones merged into one tag with two parents).
- Decks: Countries, Flags, History facts, Famous people (20 cards each) in decks/*.json; import with
  scripts/import_deck.py.
- Phases 0–4 done, plus a slim Phase 5: categories (flat) — Category entity (adjacency list, ParentId
  unused so far), category on cards, quiz by category from the home page.
- scripts/import_folder.py imports a folder of <Answer>/<image> as image cards in a category.
- Real DB contains "People in history" (10) with "Women in history" (12) nested under it, imported from media/ (not in git).
- Nested categories work in the API (parentId, no cycles) and studying a parent includes its whole subtree.
  The web shows the tree, but there's no UI yet to set a parent — done via PUT /api/categories/{id}.

## Phase 7 + 8 (done)
- Players, typed answers with right/wrong, 2-player games (practice only), stats page.
- Decks: decks/*.json + scripts/import_deck.py; Windows storage + FSLogix imported under "IT administration".
- scripts/import_wikimedia.py: Wikidata was rate-limiting (outage) when written — the Commons/upload half is
  verified, the Wikidata query isn't yet. Run it once Wikidata recovers.

## Next step
- Rest of Phase 5: categories page (rename/delete), filter card list by category,
  "Next category" on the quiz done screen.
- Phase 6 leftovers: categories page with a parent picker (move category), breadcrumbs (People › Women).

## Known issues / remember
- Deleting a card or replacing its image leaves the old file in api/uploads/ (no cleanup yet).
- A card rated "Forgot" isn't shown again in the same session; it comes back tomorrow.
- Due dates use the API machine's local midnight — revisit when adding multiple users.
- Image uploads are only checked by extension + content type (fine for a local single-user app).
- Tag names are unique ignoring case; SQLite's NOCASE only folds ASCII, so the API also checks (OrdinalIgnoreCase).
- EF runs SQLite table rebuilds at the end of a migration, after raw SQL and DROP TABLE — clear references first
  (see RemoveCategories).
