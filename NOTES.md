# Notes

## Where I left off
- Phases 0–2 done (commits 1–17): card CRUD (API + web) and a basic quiz
  (sessions of up to 10 shuffled cards, Show answer → Next → Done screen).

## Next step
- Phase 3, commit 18: add review fields to Card (Interval, Ease, DueDate, Repetitions) + migration.

## Known issues / remember
- Dates come back from SQLite without the UTC "Z" (DateTimeKind is lost). Fix before Phase 3
  relies on DueDate: a value converter in AppDbContext that marks DateTimes as UTC.
