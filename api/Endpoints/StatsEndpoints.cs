using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record DayStat(DateOnly Date, int Answered, int Correct);
/// <summary>Answers on cards with this tag (a card with several tags counts for each). Name null = untagged cards.</summary>
public record TagStat(string? Name, int Answered, int Correct);
public record CardStat(int CardId, string Answer, string? ImagePath, int Answered, int Correct);
public record GameRecord(int Played, int Won, int Lost, int Tied);

public record PlayerStats(int PlayerId, string Name, int Answered, int Correct, double Accuracy,
    int BestStreak, int CurrentStreak, DateTime? LastPlayed, List<DayStat> Last7Days,
    List<TagStat> ByTag, List<CardStat> HardestCards, GameRecord Games);

public record HeadToHead(int PlayerA, int PlayerB, int Games, int AWins, int BWins, int Ties);

public static class StatsEndpoints
{
    public static void MapStatsEndpoints(this WebApplication app)
    {
        app.MapGet("/api/players/{id:int}/stats", async (int id, AppDbContext db) =>
        {
            var player = await db.Players.FindAsync(id);
            if (player is null) return Results.NotFound();

            // Few attempts per player: load them and compute in memory (simple, easy to follow).
            var attempts = await db.Attempts.Where(a => a.PlayerId == id).OrderBy(a => a.AnsweredAt).ToListAsync();
            var cards = await db.CardsWithTags().AsNoTracking().ToDictionaryAsync(c => c.Id);

            int best = 0, run = 0;
            foreach (var a in attempts) { run = a.Correct ? run + 1 : 0; best = Math.Max(best, run); }

            var today = DateOnly.FromDateTime(DateTime.Now);
            var last7 = Enumerable.Range(0, 7).Select(i => today.AddDays(i - 6)).Select(day =>
            {
                var onDay = attempts.Where(a => DateOnly.FromDateTime(a.AnsweredAt.ToLocalTime()) == day).ToList();
                return new DayStat(day, onDay.Count, onDay.Count(a => a.Correct));
            }).ToList();

            // One row per tag the answered cards carry (their own tags, not the ones above them).
            var byTag = attempts
                .SelectMany(a => cards.GetValueOrDefault(a.CardId)?.Tags is { Count: > 0 } tags
                    ? tags.Select(tag => (Tag: (string?)tag, a.Correct))
                    : [(Tag: (string?)null, a.Correct)])
                .GroupBy(x => x.Tag)
                .Select(g => new TagStat(g.Key, g.Count(), g.Count(x => x.Correct)))
                .OrderByDescending(t => t.Answered).ThenBy(t => t.Name).ToList();

            var hardest = attempts.GroupBy(a => a.CardId)
                .Where(g => g.Any(a => !a.Correct) && cards.ContainsKey(g.Key))
                .Select(g => new CardStat(g.Key, cards[g.Key].Answer, cards[g.Key].ImagePath, g.Count(), g.Count(a => a.Correct)))
                .OrderByDescending(c => c.Answered - c.Correct).ThenBy(c => (double)c.Correct / c.Answered)
                .Take(5).ToList();

            var results = await FinishedTwoPlayerResults(db, id);
            var games = new GameRecord(results.Count,
                results.Count(r => r.WinnerId == id), results.Count(r => r.WinnerId is { } w && w != id),
                results.Count(r => r.WinnerId is null));

            var correct = attempts.Count(a => a.Correct);
            return Results.Ok(new PlayerStats(id, player.Name, attempts.Count, correct,
                attempts.Count == 0 ? 0 : Math.Round(100.0 * correct / attempts.Count, 1),
                best, run, attempts.LastOrDefault()?.AnsweredAt, last7, byTag, hardest, games));
        });

        app.MapGet("/api/players/head-to-head", async (int a, int b, AppDbContext db) =>
        {
            var results = (await FinishedTwoPlayerResults(db, a))
                .Where(r => r.Scores.Any(s => s.PlayerId == b)).ToList();
            return Results.Ok(new HeadToHead(a, b, results.Count,
                results.Count(r => r.WinnerId == a), results.Count(r => r.WinnerId == b),
                results.Count(r => r.WinnerId is null)));
        });
    }

    private static async Task<List<GameResult>> FinishedTwoPlayerResults(AppDbContext db, int playerId)
    {
        var ids = await db.Games
            .Where(g => g.FinishedAt != null && g.Players.Count == 2 && g.Players.Any(p => p.PlayerId == playerId))
            .Select(g => g.Id).ToListAsync();
        var results = new List<GameResult>();
        foreach (var gid in ids)
            if (await GameEndpoints.Result(db, gid) is { } r) results.Add(r);
        return results;
    }
}
