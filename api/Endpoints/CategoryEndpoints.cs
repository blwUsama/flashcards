using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

public record CategoryInput(string? Name, int? ParentId = null);

public record CategoryDto(int Id, string Name, int? ParentId, int CardCount, int DueCount);

public static class CategoryEndpoints
{
    public static void MapCategoryEndpoints(this WebApplication app)
    {
        var categories = app.MapGroup("/api/categories");

        // All categories (A–Z) with how many cards they have and how many are due now.
        categories.MapGet("/", async (AppDbContext db) =>
        {
            var now = DateTime.UtcNow;
            var counts = await db.Cards
                .Where(c => c.CategoryId != null)
                .GroupBy(c => c.CategoryId!.Value)
                .Select(g => new { Id = g.Key, Cards = g.Count(), Due = g.Count(c => c.DueDate <= now) })
                .ToDictionaryAsync(x => x.Id);

            var list = await db.Categories.OrderBy(c => c.Name).ToListAsync();
            return list.Select(c => new CategoryDto(
                c.Id, c.Name, c.ParentId,
                counts.GetValueOrDefault(c.Id)?.Cards ?? 0,
                counts.GetValueOrDefault(c.Id)?.Due ?? 0));
        });

        categories.MapPost("/", async (CategoryInput input, AppDbContext db) =>
        {
            if (await Validate(input, db, exceptId: null) is { } errors) return Results.ValidationProblem(errors);

            var category = new Category { Name = input.Name!.Trim(), ParentId = input.ParentId };
            db.Categories.Add(category);
            await db.SaveChangesAsync();
            return Results.Created($"/api/categories/{category.Id}", new CategoryDto(category.Id, category.Name, category.ParentId, 0, 0));
        });

        categories.MapPut("/{id:int}", async (int id, CategoryInput input, AppDbContext db) =>
        {
            var category = await db.Categories.FindAsync(id);
            if (category is null) return Results.NotFound();
            if (await Validate(input, db, exceptId: id) is { } errors) return Results.ValidationProblem(errors);

            category.Name = input.Name!.Trim();
            category.ParentId = input.ParentId;
            await db.SaveChangesAsync();

            var now = DateTime.UtcNow;
            var cardCount = await db.Cards.CountAsync(c => c.CategoryId == id);
            var dueCount = await db.Cards.CountAsync(c => c.CategoryId == id && c.DueDate <= now);
            return Results.Ok(new CategoryDto(category.Id, category.Name, category.ParentId, cardCount, dueCount));
        });

        // Refused (409) while the category still has cards or subcategories.
        categories.MapDelete("/{id:int}", async (int id, AppDbContext db) =>
        {
            var category = await db.Categories.FindAsync(id);
            if (category is null) return Results.NotFound();
            if (await db.Cards.AnyAsync(c => c.CategoryId == id) || await db.Categories.AnyAsync(c => c.ParentId == id))
                return Results.Conflict(new { error = "Move or delete this category's cards first." });

            db.Categories.Remove(category);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    // Name required and unique among siblings (case-insensitive). Parent must exist, and a category
    // can't be moved under itself or anything below it (that would make a loop).
    private static async Task<Dictionary<string, string[]>?> Validate(CategoryInput input, AppDbContext db, int? exceptId)
    {
        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name))
            return new() { ["name"] = ["Name is required."] };

        if (input.ParentId is { } parentId)
        {
            var all = await db.Categories.AsNoTracking().ToListAsync();
            if (all.All(c => c.Id != parentId))
                return new() { ["parentId"] = ["Parent category does not exist."] };
            if (exceptId is { } id && CategoryTree.SubtreeIds(all, id).Contains(parentId))
                return new() { ["parentId"] = ["A category can't be moved under itself or its subcategories."] };
        }

        var taken = await db.Categories.AnyAsync(c =>
            c.ParentId == input.ParentId && c.Id != exceptId && c.Name.ToLower() == name.ToLower());
        return taken ? new() { ["name"] = [$"A category named \"{name}\" already exists here."] } : null;
    }
}
