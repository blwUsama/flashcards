# Notes

## Where I left off
- Phase 0, commits 1–5 done: repo, Angular app, Tailwind, .NET API, Angular ↔ API connection.
- The page shows "API: ok" when both apps are running (temporary health check).

## Next step
- Commit 6: add EF Core + SQLite (empty database, first migration).
- Commit 7: run instructions in README.

## Machine gotchas
- Arch: the API won't build until `sudo pacman -S aspnet-targeting-pack` is installed
  (error NETSDK1226). Temporary workaround without sudo:
  `AllowMissingPrunePackageData=true dotnet run`.
