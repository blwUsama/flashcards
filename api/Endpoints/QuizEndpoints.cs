using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public static class QuizEndpoints
{
    public static void MapQuizEndpoints(this WebApplication app)
    {
        var quiz = app.MapGroup("/api/quiz");

        // Cards whose review is due, most overdue first.
        // Optional ?tag=a&tag=b[&match=any] filter: see TagFilter (each tag includes every tag below it).
        quiz.MapGet("/due", async (string[]? tag, string? match, AppDbContext db) =>
        {
            var now = DateTime.UtcNow;
            var query = await TagFilter.ApplyAsync(db.CardsWithTags().Where(c => c.DueDate <= now), db, tag, TagFilter.IsAny(match));
            return await query.OrderBy(c => c.DueDate).ToListAsync();
        });
    }
}
