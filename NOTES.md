# Notes

## Where I left off
- Phases 0–4 done, plus a slim Phase 5: categories (flat) — Category entity (adjacency list, ParentId
  unused so far), category on cards, quiz by category from the home page.
- scripts/import_folder.py imports a folder of <Answer>/<image> as image cards in a category.
- Real DB contains "People in history" (10) and "Women in history" (12), imported from media/ (not in git).

## Next step
- Rest of Phase 5: categories page (rename/delete), filter card list by category,
  "Next category" on the quiz done screen.
- Then Phase 6: nested categories (save the roadmap as ROADMAP.md first).

## Known issues / remember
- Deleting a card or replacing its image leaves the old file in api/uploads/ (no cleanup yet).
- A card rated "Forgot" isn't shown again in the same session; it comes back tomorrow.
- Due dates use the API machine's local midnight — revisit when adding multiple users.
- Image uploads are only checked by extension + content type (fine for a local single-user app).
- SQLite treats NULLs as distinct in unique indexes, so top-level category names are checked in the API.
