using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public static class QuizEndpoints
{
    public static void MapQuizEndpoints(this WebApplication app)
    {
        var quiz = app.MapGroup("/api/quiz");

        // Cards whose review is due, most overdue first.
        quiz.MapGet("/due", async (AppDbContext db) =>
        {
            var now = DateTime.UtcNow;
            return await db.Cards
                .Where(c => c.DueDate <= now)
                .OrderBy(c => c.DueDate)
                .ToListAsync();
        });
    }
}
