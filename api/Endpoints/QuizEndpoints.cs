using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public static class QuizEndpoints
{
    public static void MapQuizEndpoints(this WebApplication app)
    {
        var quiz = app.MapGroup("/api/quiz");

        // Cards whose review is due, most overdue first. Optional ?categoryId= filter.
        quiz.MapGet("/due", async (int? categoryId, AppDbContext db) =>
        {
            var now = DateTime.UtcNow;
            return await db.Cards
                .Where(c => c.DueDate <= now)
                .Where(c => categoryId == null || c.CategoryId == categoryId)
                .OrderBy(c => c.DueDate)
                .ToListAsync();
        });
    }
}
