using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record AttemptInput(int? PlayerId, int? CardId, bool? Correct, AttemptMode? Mode, int? GameId = null,
    bool? Hinted = null);

public static class AttemptEndpoints
{
    public static void MapAttemptEndpoints(this WebApplication app)
    {
        // Record one answer: { playerId, cardId, correct, mode: "study" | "practice", gameId?, hinted? }
        app.MapPost("/api/attempts", async (AttemptInput input, AppDbContext db) =>
        {
            var errors = new Dictionary<string, string[]>();
            if (input.PlayerId is not { } playerId || !await db.Players.AnyAsync(p => p.Id == playerId))
                errors["playerId"] = ["Player does not exist."];
            if (input.CardId is not { } cardId || !await db.Cards.AnyAsync(c => c.Id == cardId))
                errors["cardId"] = ["Card does not exist."];
            if (input.Correct is null) errors["correct"] = ["Correct (true/false) is required."];
            if (input.Mode is null) errors["mode"] = ["Mode is required: study or practice."];
            if (input.GameId is { } gameId &&
                !await db.Set<GamePlayer>().AnyAsync(gp => gp.GameId == gameId && gp.PlayerId == input.PlayerId))
                errors["gameId"] = ["That player is not in this game."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var attempt = new Attempt
            {
                PlayerId = input.PlayerId!.Value,
                CardId = input.CardId!.Value,
                Correct = input.Correct!.Value,
                Mode = input.Mode!.Value,
                GameId = input.GameId,
                Hinted = input.Hinted ?? false,
            };
            db.Attempts.Add(attempt);
            await db.SaveChangesAsync();
            return Results.Created($"/api/attempts/{attempt.Id}", attempt);
        });
    }
}
