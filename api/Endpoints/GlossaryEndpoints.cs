using Flashcards.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Endpoints;

/// <summary>A glossary entry as sent by the app, the import script or a deck file ("glossary": [...]).</summary>
public record GlossaryInput(string? Term, string? Definition, List<string>? Aliases = null, string? InfoUrl = null);

public static class GlossaryEndpoints
{
    public const int MaxTermLength = 100;
    public const int MaxDefinitionLength = 1000;

    public static void MapGlossaryEndpoints(this WebApplication app)
    {
        var glossary = app.MapGroup("/api/glossary");

        // Every term, A–Z. The quiz loads them once and marks the ones a question uses.
        glossary.MapGet("/", async (AppDbContext db) =>
            (await db.Glossary.AsNoTracking().ToListAsync())
                .OrderBy(g => g.Term, StringComparer.OrdinalIgnoreCase).ToList());

        glossary.MapPost("/", async (GlossaryInput input, AppDbContext db) =>
        {
            if (await ValidateAsync(input, db, id: null) is { } errors) return Results.ValidationProblem(errors);
            var term = new GlossaryTerm { Term = "", Definition = "" };
            Apply(term, input);
            db.Glossary.Add(term);
            await db.SaveChangesAsync();
            return Results.Created($"/api/glossary/{term.Id}", term);
        });

        glossary.MapPut("/{id:int}", async (int id, GlossaryInput input, AppDbContext db) =>
        {
            var term = await db.Glossary.FindAsync(id);
            if (term is null) return Results.NotFound();
            if (await ValidateAsync(input, db, id) is { } errors) return Results.ValidationProblem(errors);
            Apply(term, input);
            await db.SaveChangesAsync();
            return Results.Ok(term);
        });

        glossary.MapDelete("/{id:int}", async (int id, AppDbContext db) =>
        {
            var deleted = await db.Glossary.Where(g => g.Id == id).ExecuteDeleteAsync();
            return deleted > 0 ? Results.NoContent() : Results.NotFound();
        });
    }

    /// <summary>What's wrong with the entry itself (not checking duplicates), or null if it's fine.</summary>
    public static Dictionary<string, string[]>? Validate(GlossaryInput input)
    {
        var errors = new Dictionary<string, string[]>();
        var term = input.Term?.Trim() ?? "";
        if (term.Length == 0) errors["term"] = ["Term is required."];
        else if (term.Length > MaxTermLength) errors["term"] = [$"At most {MaxTermLength} characters."];
        var definition = input.Definition?.Trim() ?? "";
        if (definition.Length == 0) errors["definition"] = ["Definition is required."];
        else if (definition.Length > MaxDefinitionLength) errors["definition"] = [$"At most {MaxDefinitionLength} characters."];
        if (input.Aliases?.Any(a => a?.Trim().Length > MaxTermLength) == true)
            errors["aliases"] = [$"Each alias: at most {MaxTermLength} characters."];
        if (!string.IsNullOrWhiteSpace(input.InfoUrl) && !IsWebLink(input.InfoUrl))
            errors["infoUrl"] = ["Link must start with http:// or https://"];
        return errors.Count > 0 ? errors : null;
    }

    private static async Task<Dictionary<string, string[]>?> ValidateAsync(GlossaryInput input, AppDbContext db, int? id)
    {
        if (Validate(input) is { } errors) return errors;
        var term = input.Term!.Trim();
        // The column is NOCASE, so this ignores case like the unique index does.
        if (await db.Glossary.AnyAsync(g => g.Term == term && g.Id != id))
            return new() { ["term"] = [$"\"{term}\" is already in the glossary."] };
        return null;
    }

    /// <summary>Copies a valid entry onto the term, trimmed (aliases: no blanks, no repeats, not the term itself).</summary>
    public static void Apply(GlossaryTerm term, GlossaryInput input)
    {
        term.Term = input.Term!.Trim();
        term.Definition = input.Definition!.Trim();
        term.Aliases = (input.Aliases ?? []).Select(a => a?.Trim() ?? "")
            .Where(a => a.Length > 0 && !a.Equals(term.Term, StringComparison.OrdinalIgnoreCase))
            .Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        term.InfoUrl = string.IsNullOrWhiteSpace(input.InfoUrl) ? null : input.InfoUrl.Trim();
    }

    private static bool IsWebLink(string url) =>
        Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == "http" || uri.Scheme == "https");
}
