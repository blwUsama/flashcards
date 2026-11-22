using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

/// <summary>ParentIds: the tag's direct broader tags. On update, null keeps the current parents.</summary>
public record TagInput(string? Name, List<int>? ParentIds = null);

/// <summary>A tag with counts of the cards under it (its own and every tag below it, each card once).</summary>
public record TagDto(int Id, string Name, List<int> ParentIds, int CardCount, int DueCount);

public static class TagEndpoints
{
    public static void MapTagEndpoints(this WebApplication app)
    {
        var tags = app.MapGroup("/api/tags");

        // All tags A–Z with their direct parents and counts.
        tags.MapGet("/", (AppDbContext db) => ListWithCounts(db));

        tags.MapPost("/", async (TagInput input, AppDbContext db) =>
        {
            var name = TagNames.Clean(input.Name);
            if (await Validate(db, name, input.ParentIds, exceptId: null) is { } errors)
                return Results.ValidationProblem(errors);

            var tag = new Tag { Name = name };
            db.Tags.Add(tag);
            await db.SaveChangesAsync();
            foreach (var parentId in (input.ParentIds ?? []).Distinct())
                db.TagParents.Add(new TagParent { TagId = tag.Id, ParentId = parentId });
            await db.SaveChangesAsync();
            return Results.Created($"/api/tags/{tag.Id}", (await ListWithCounts(db)).First(t => t.Id == tag.Id));
        });

        // Rename and/or set the direct parents, e.g. insert "Cars" between "Vehicles" and "Dacia":
        // POST Cars with parentIds [Vehicles], then PUT Dacia with parentIds [Cars].
        tags.MapPut("/{id:int}", async (int id, TagInput input, AppDbContext db) =>
        {
            var tag = await db.Tags.FindAsync(id);
            if (tag is null) return Results.NotFound();
            var name = input.Name is null ? tag.Name : TagNames.Clean(input.Name);
            if (await Validate(db, name, input.ParentIds, exceptId: id) is { } errors)
                return Results.ValidationProblem(errors);

            tag.Name = name;
            if (input.ParentIds is { } parentIds)
            {
                db.TagParents.RemoveRange(db.TagParents.Where(l => l.TagId == id));
                foreach (var parentId in parentIds.Distinct())
                    db.TagParents.Add(new TagParent { TagId = id, ParentId = parentId });
            }
            await db.SaveChangesAsync();
            return Results.Ok((await ListWithCounts(db)).First(t => t.Id == id));
        });

        // Removes the tag from its cards. Its children are linked to its parents instead, so a chain stays
        // connected: deleting "Cars" from Vehicles → Cars → Dacia leaves Vehicles → Dacia.
        tags.MapDelete("/{id:int}", async (int id, AppDbContext db) =>
        {
            var tag = await db.Tags.FindAsync(id);
            if (tag is null) return Results.NotFound();

            var links = await db.TagParents.ToListAsync();
            var parents = links.Where(l => l.TagId == id).Select(l => l.ParentId).ToList();
            var children = links.Where(l => l.ParentId == id).Select(l => l.TagId).ToList();
            foreach (var child in children)
                foreach (var parent in parents)
                    if (!links.Any(l => l.TagId == child && l.ParentId == parent))
                        db.TagParents.Add(new TagParent { TagId = child, ParentId = parent });
            db.TagParents.RemoveRange(links.Where(l => l.TagId == id || l.ParentId == id));
            db.CardTags.RemoveRange(db.CardTags.Where(ct => ct.TagId == id));
            db.Tags.Remove(tag);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static async Task<List<TagDto>> ListWithCounts(AppDbContext db)
    {
        var now = DateTime.UtcNow;
        var tags = await db.Tags.AsNoTracking().ToListAsync();
        var links = await TagGraph.LinksAsync(db);
        var cardTags = await db.CardTags.AsNoTracking().Select(ct => new { ct.CardId, ct.TagId }).ToListAsync();
        var due = (await db.Cards.Where(c => c.DueDate <= now).Select(c => c.Id).ToListAsync()).ToHashSet();
        var cardsByTag = cardTags.ToLookup(ct => ct.TagId, ct => ct.CardId);
        var parentsOf = links.ToLookup(l => l.TagId, l => l.ParentId);

        return tags.OrderBy(t => t.Name, StringComparer.CurrentCultureIgnoreCase).Select(t =>
        {
            var cards = TagGraph.Descendants(links, t.Id).SelectMany(id => cardsByTag[id]).ToHashSet();
            return new TagDto(t.Id, t.Name, parentsOf[t.Id].Order().ToList(), cards.Count, cards.Count(due.Contains));
        }).ToList();
    }

    // Name required, unique ignoring case. Parents must exist, and a tag can't be put under itself or
    // anything below it (that would make a loop).
    private static async Task<Dictionary<string, string[]>?> Validate(AppDbContext db, string name, List<int>? parentIds, int? exceptId)
    {
        if (TagNames.Problem(name) is { } problem) return new() { ["name"] = [problem] };

        var all = await db.Tags.AsNoTracking().ToListAsync();
        if (all.Any(t => t.Id != exceptId && string.Equals(t.Name, name, StringComparison.OrdinalIgnoreCase)))
            return new() { ["name"] = [$"A tag named \"{name}\" already exists."] };

        if (parentIds is { Count: > 0 })
        {
            if (parentIds.Any(p => all.All(t => t.Id != p)))
                return new() { ["parentIds"] = ["Parent tag does not exist."] };
            if (exceptId is { } id)
            {
                // Check against the graph without this tag's current parents (they're being replaced).
                var links = (await TagGraph.LinksAsync(db)).Where(l => l.TagId != id).ToList();
                if (parentIds.Any(p => TagGraph.WouldCreateCycle(links, id, p)))
                    return new() { ["parentIds"] = ["A tag can't be put under itself or a tag below it."] };
            }
        }
        return null;
    }
}
