# Notes

## Where I left off
- Phases 0–4 done (commits 1–28): card CRUD, quiz with SM-2 spaced repetition
  (rating buttons, due cards only, home page due count), and question images.

## Next step
- Phase 5: categories (flat) — Category table, each card in one category, quiz by category.

## Known issues / remember
- Deleting a card or replacing its image leaves the old file in api/uploads/ (no cleanup yet).
- A card rated "Forgot" isn't shown again in the same session; it comes back tomorrow.
- Due dates use the API machine's local midnight — revisit when adding multiple users.
- Image uploads are only checked by extension + content type (fine for a local single-user app).
