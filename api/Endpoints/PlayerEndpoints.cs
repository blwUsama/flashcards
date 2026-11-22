using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record PlayerInput(string? Name);

public static class PlayerEndpoints
{
    public static void MapPlayerEndpoints(this WebApplication app)
    {
        var players = app.MapGroup("/api/players");

        players.MapGet("/", async (AppDbContext db) => await db.Players.OrderBy(p => p.Name).ToListAsync());

        players.MapPost("/", async (PlayerInput input, AppDbContext db) =>
        {
            var name = input.Name?.Trim();
            if (string.IsNullOrEmpty(name))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["name"] = ["Name is required."] });
            if (await db.Players.AnyAsync(p => p.Name.ToLower() == name.ToLower()))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["name"] = [$"\"{name}\" already exists."] });

            var player = new Player { Name = name };
            db.Players.Add(player);
            await db.SaveChangesAsync();
            return Results.Created($"/api/players/{player.Id}", player);
        });

        players.MapDelete("/{id:int}", async (int id, AppDbContext db) =>
        {
            var deleted = await db.Players.Where(p => p.Id == id).ExecuteDeleteAsync();
            return deleted > 0 ? Results.NoContent() : Results.NotFound();
        });
    }
}
