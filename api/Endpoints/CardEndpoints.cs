using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public static class CardEndpoints
{
    public static void MapCardEndpoints(this WebApplication app)
    {
        var cards = app.MapGroup("/api/cards");

        // Newest first.
        cards.MapGet("/", async (AppDbContext db) =>
            await db.Cards.OrderByDescending(c => c.Id).ToListAsync());
    }
}
