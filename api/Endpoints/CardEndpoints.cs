using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record CardInput(string? Question, string? Answer);

public static class CardEndpoints
{
    public static void MapCardEndpoints(this WebApplication app)
    {
        var cards = app.MapGroup("/api/cards");

        // Newest first.
        cards.MapGet("/", async (AppDbContext db) =>
            await db.Cards.OrderByDescending(c => c.Id).ToListAsync());

        cards.MapPost("/", async (CardInput input, AppDbContext db) =>
        {
            if (Validate(input) is { } errors) return Results.ValidationProblem(errors);

            var card = new Card { Question = input.Question!.Trim(), Answer = input.Answer!.Trim() };
            db.Cards.Add(card);
            await db.SaveChangesAsync();
            return Results.Created($"/api/cards/{card.Id}", card);
        });
    }

    // Returns null when the input is valid.
    private static Dictionary<string, string[]>? Validate(CardInput input)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(input.Question)) errors["question"] = ["Question is required."];
        if (string.IsNullOrWhiteSpace(input.Answer)) errors["answer"] = ["Answer is required."];
        return errors.Count > 0 ? errors : null;
    }
}
