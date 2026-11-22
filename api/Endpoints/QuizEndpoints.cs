using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public static class QuizEndpoints
{
    public static void MapQuizEndpoints(this WebApplication app)
    {
        var quiz = app.MapGroup("/api/quiz");

        // Cards whose review is due, most overdue first.
        // Optional ?categoryId= filter: a category includes all its subcategories.
        // Optional ?tag=a&tag=b[&match=any] filter: see TagFilter (each tag includes every tag below it).
        quiz.MapGet("/due", async (int? categoryId, string[]? tag, string? match, AppDbContext db) =>
        {
            var now = DateTime.UtcNow;
            var query = db.CardsWithTags().Where(c => c.DueDate <= now);
            if (categoryId is { } id)
            {
                var ids = await CategoryTree.SubtreeIdsAsync(db, id);
                query = query.Where(c => c.CategoryId != null && ids.Contains(c.CategoryId.Value));
            }
            query = await TagFilter.ApplyAsync(query, db, tag, TagFilter.IsAny(match));
            return await query.OrderBy(c => c.DueDate).ToListAsync();
        });
    }
}
