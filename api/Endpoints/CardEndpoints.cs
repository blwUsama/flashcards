using Flashcards.Api.Answers;
using Flashcards.Api.Data;
using Flashcards.Api.Scheduling;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record CardInput(string? Question, string? Answer, string? ImagePath = null, int? CategoryId = null,
    string? ImageCredit = null, string? InfoUrl = null, List<string>? Notes = null, List<string>? MoreImagePaths = null);

public record ReviewInput(Rating? Rating);

public record CheckInput(string? Guess);

/// <summary>Result of checking a guess: right/wrong, why, and the card's answer to reveal.</summary>
public record CheckResult(bool Correct, MatchKind Kind, string Answer);

public static class CardEndpoints
{
    public static void MapCardEndpoints(this WebApplication app)
    {
        var cards = app.MapGroup("/api/cards");

        // Stored (shuffled) order. Optional ?categoryId= filter (includes subcategories).
        cards.MapGet("/", async (int? categoryId, AppDbContext db) =>
        {
            var query = db.Cards.AsQueryable();
            if (categoryId is { } id)
            {
                var ids = await CategoryTree.SubtreeIdsAsync(db, id);
                query = query.Where(c => c.CategoryId != null && ids.Contains(c.CategoryId.Value));
            }
            return await query.OrderBy(c => c.Position).ThenBy(c => c.Id).ToListAsync();
        });

        cards.MapPost("/", async (CardInput input, AppDbContext db) =>
        {
            if (await Validate(input, db) is { } errors) return Results.ValidationProblem(errors);

            var card = new Card
            {
                Question = input.Question?.Trim() ?? "",
                Answer = input.Answer!.Trim(),
                ImagePath = NullIfBlank(input.ImagePath),
                CategoryId = input.CategoryId,
                ImageCredit = NullIfBlank(input.ImageCredit),
                InfoUrl = NullIfBlank(input.InfoUrl),
                Notes = CleanNotes(input.Notes),
                MoreImagePaths = CleanNotes(input.MoreImagePaths),
            };
            db.Cards.Add(card);
            await db.SaveChangesAsync();
            return Results.Created($"/api/cards/{card.Id}", card);
        });

        cards.MapPut("/{id:int}", async (int id, CardInput input, AppDbContext db) =>
        {
            if (await Validate(input, db) is { } errors) return Results.ValidationProblem(errors);

            var card = await db.Cards.FindAsync(id);
            if (card is null) return Results.NotFound();

            card.Question = input.Question?.Trim() ?? "";
            card.Answer = input.Answer!.Trim();
            card.ImagePath = NullIfBlank(input.ImagePath);
            card.CategoryId = input.CategoryId;
            if (input.ImageCredit is not null) card.ImageCredit = NullIfBlank(input.ImageCredit);
            card.InfoUrl = NullIfBlank(input.InfoUrl);
            if (input.Notes is not null) card.Notes = CleanNotes(input.Notes); // null = keep existing notes
            if (input.MoreImagePaths is not null) card.MoreImagePaths = CleanNotes(input.MoreImagePaths);
            await db.SaveChangesAsync();
            return Results.Ok(card);
        });

        cards.MapDelete("/{id:int}", async (int id, AppDbContext db) =>
        {
            var deleted = await db.Cards.Where(c => c.Id == id).ExecuteDeleteAsync();
            return deleted > 0 ? Results.NoContent() : Results.NotFound();
        });

        // Give every card a new random position (reshuffles the stored order; ids stay the same).
        cards.MapPost("/reshuffle", async (AppDbContext db) =>
        {
            var all = await db.Cards.ToListAsync();
            var positions = Enumerable.Range(0, all.Count).OrderBy(_ => Random.Shared.Next()).ToList();
            for (var i = 0; i < all.Count; i++) all[i].Position = positions[i];
            await db.SaveChangesAsync();
            return Results.Ok(new { reshuffled = all.Count });
        });

        // Judge a typed guess with the shared answer matcher (same rules in every quiz mode).
        cards.MapPost("/{id:int}/check", async (int id, CheckInput input, AppDbContext db) =>
        {
            var card = await db.Cards.FindAsync(id);
            if (card is null) return Results.NotFound();
            var result = AnswerMatcher.Match(input.Guess ?? "", card.Answer);
            return Results.Ok(new CheckResult(result.Correct, result.Kind, card.Answer));
        });

        // Record how well the card was remembered and schedule its next review (SM-2).
        cards.MapPost("/{id:int}/review", async (int id, ReviewInput input, AppDbContext db) =>
        {
            if (input.Rating is not { } rating)
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["rating"] = ["Rating is required: forgot, hard, good or easy."],
                });

            var card = await db.Cards.FindAsync(id);
            if (card is null) return Results.NotFound();

            var next = Sm2.Review(new ReviewState(card.Repetitions, card.Interval, card.Ease), rating);
            card.Repetitions = next.Repetitions;
            card.Interval = next.Interval;
            card.Ease = next.Ease;
            // Due from local midnight of that day, so "tomorrow" means tomorrow morning,
            // not exactly 24 hours from now. (Local = the machine running the API.)
            card.DueDate = DateTime.Today.AddDays(next.Interval).ToUniversalTime();

            await db.SaveChangesAsync();
            return Results.Ok(card);
        });
    }

    // Returns null when the input is valid.
    private static async Task<Dictionary<string, string[]>?> Validate(CardInput input, AppDbContext db)
    {
        var errors = new Dictionary<string, string[]>();
        var imagePath = NullIfBlank(input.ImagePath);
        if (string.IsNullOrWhiteSpace(input.Question) && imagePath is null)
            errors["question"] = ["Question text or an image is required."];
        if (imagePath is not null && !imagePath.StartsWith("/api/images/"))
            errors["imagePath"] = ["Image must be uploaded through /api/images."];
        if (input.MoreImagePaths?.Any(p => !string.IsNullOrWhiteSpace(p) && !p.Trim().StartsWith("/api/images/")) == true)
            errors["moreImagePaths"] = ["Images must be uploaded through /api/images."];
        if (string.IsNullOrWhiteSpace(input.Answer)) errors["answer"] = ["Answer is required."];
        if (NullIfBlank(input.InfoUrl) is { } url &&
            !(Uri.TryCreate(url, UriKind.Absolute, out var uri) && (uri.Scheme == "http" || uri.Scheme == "https")))
            errors["infoUrl"] = ["Link must start with http:// or https://"];
        if (input.CategoryId is { } categoryId && !await db.Categories.AnyAsync(c => c.Id == categoryId))
            errors["categoryId"] = ["Category does not exist."];
        return errors.Count > 0 ? errors : null;
    }

    /// <summary>Trims notes and drops empty ones.</summary>
    private static List<string> CleanNotes(List<string>? notes) =>
        notes?.Select(n => n.Trim()).Where(n => n.Length > 0).ToList() ?? [];

    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
