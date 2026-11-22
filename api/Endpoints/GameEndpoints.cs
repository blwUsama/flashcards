using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

/// <summary>Match: "all" (default) or "any", as in the card filters.</summary>
public record GameInput(int[]? PlayerIds, int? CategoryId, AttemptMode? Mode, List<string>? Tags = null, string? Match = null);

public record PlayerScore(int PlayerId, string Name, int Answered, int Correct);

/// <summary>A game with live scores. WinnerId is set once finished with 2 players and no tie.</summary>
public record GameResult(int Id, int? CategoryId, List<string> Tags, bool MatchAny, AttemptMode Mode, DateTime CreatedAt,
    DateTime? FinishedAt, List<PlayerScore> Scores, int? WinnerId);

public static class GameEndpoints
{
    public static void MapGameEndpoints(this WebApplication app)
    {
        var games = app.MapGroup("/api/games");

        // Start a game: { playerIds: [1] or [1, 2], categoryId?, tags?, match?, mode: study | practice }.
        games.MapPost("/", async (GameInput input, AppDbContext db) =>
        {
            var ids = input.PlayerIds ?? [];
            var errors = new Dictionary<string, string[]>();
            if (ids.Length is < 1 or > 2 || ids.Distinct().Count() != ids.Length)
                errors["playerIds"] = ["Choose 1 or 2 different players."];
            else if (await db.Players.CountAsync(p => ids.Contains(p.Id)) != ids.Length)
                errors["playerIds"] = ["Player does not exist."];
            if (input.Mode is null) errors["mode"] = ["Mode is required: study or practice."];
            if (input.CategoryId is { } categoryId && !await db.Categories.AnyAsync(c => c.Id == categoryId))
                errors["categoryId"] = ["Category does not exist."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var game = new Game
            {
                CategoryId = input.CategoryId,
                Tags = TagFilter.CleanNames(input.Tags),
                MatchAny = TagFilter.IsAny(input.Match),
                Mode = input.Mode!.Value,
                Players = ids.Select((id, seat) => new GamePlayer { PlayerId = id, Seat = seat }).ToList(),
            };
            db.Games.Add(game);
            await db.SaveChangesAsync();
            return Results.Created($"/api/games/{game.Id}", await Result(db, game.Id));
        });

        games.MapGet("/{id:int}", async (int id, AppDbContext db) =>
            await Result(db, id) is { } result ? Results.Ok(result) : Results.NotFound());

        games.MapPost("/{id:int}/finish", async (int id, AppDbContext db) =>
        {
            var game = await db.Games.FindAsync(id);
            if (game is null) return Results.NotFound();
            game.FinishedAt ??= DateTime.UtcNow;
            await db.SaveChangesAsync();
            return Results.Ok(await Result(db, id));
        });
    }

    public static async Task<GameResult?> Result(AppDbContext db, int id)
    {
        var game = await db.Games.Include(g => g.Players).AsNoTracking().FirstOrDefaultAsync(g => g.Id == id);
        if (game is null) return null;

        var seats = game.Players.OrderBy(p => p.Seat).Select(p => p.PlayerId).ToList();
        var names = await db.Players.Where(p => seats.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.Name);
        var attempts = await db.Attempts.Where(a => a.GameId == id)
            .GroupBy(a => a.PlayerId)
            .Select(g => new { PlayerId = g.Key, Answered = g.Count(), Correct = g.Count(a => a.Correct) })
            .ToDictionaryAsync(x => x.PlayerId);

        var scores = seats.Select(pid => new PlayerScore(pid, names.GetValueOrDefault(pid, "?"),
            attempts.GetValueOrDefault(pid)?.Answered ?? 0, attempts.GetValueOrDefault(pid)?.Correct ?? 0)).ToList();
        int? winner = game.FinishedAt is not null && scores.Count == 2 && scores[0].Correct != scores[1].Correct
            ? scores.MaxBy(s => s.Correct)!.PlayerId
            : null;
        return new GameResult(game.Id, game.CategoryId, game.Tags, game.MatchAny, game.Mode, game.CreatedAt, game.FinishedAt, scores, winner);
    }
}
