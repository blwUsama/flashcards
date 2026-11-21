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

        // All categories (A–Z). Counts include cards in subcategories.
        categories.MapGet("/", (AppDbContext db) => ListWithCounts(db));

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

            return Results.Ok((await ListWithCounts(db)).First(c => c.Id == id));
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

    private static async Task<List<CategoryDto>> ListWithCounts(AppDbContext db)
    {
        var now = DateTime.UtcNow;
        var own = await db.Cards
            .Where(c => c.CategoryId != null)
            .GroupBy(c => c.CategoryId!.Value)
            .Select(g => new { Id = g.Key, Cards = g.Count(), Due = g.Count(c => c.DueDate <= now) })
            .ToDictionaryAsync(x => x.Id);

        var all = await db.Categories.AsNoTracking().OrderBy(c => c.Name).ToListAsync();
        return all.Select(c =>
        {
            var subtree = CategoryTree.SubtreeIds(all, c.Id);
            return new CategoryDto(c.Id, c.Name, c.ParentId,
                subtree.Sum(id => own.GetValueOrDefault(id)?.Cards ?? 0),
                subtree.Sum(id => own.GetValueOrDefault(id)?.Due ?? 0));
        }).ToList();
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
