using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>
/// Fills an empty database with the starter decks from decks/*.json (same format as scripts/import_deck.py),
/// so a fresh clone has something to study. Runs only when there are no cards and no tags yet, so deleting
/// the seeded cards later doesn't bring them back. Images are copied into the uploads folder.
/// Config: "Seed:Enabled" (default true), "Seed:DecksPath" (default "../decks", relative to the API folder).
/// </summary>
public static class DeckSeeder
{
    /// <summary>Decks in the folder that are only format samples.</summary>
    private static readonly HashSet<string> Skip = new(StringComparer.OrdinalIgnoreCase) { "example.json" };
    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
        { ".jpg", ".jpeg", ".png", ".gif", ".webp" };

    public static async Task<int> SeedIfEmptyAsync(AppDbContext db, string decksFolder, string uploadsFolder, ILogger log)
    {
        if (await db.Cards.AnyAsync() || await db.Tags.AnyAsync()) return 0;
        if (!Directory.Exists(decksFolder))
        {
            log.LogWarning("No starter decks: folder {Folder} not found.", decksFolder);
            return 0;
        }
        Directory.CreateDirectory(uploadsFolder);

        var tags = new Dictionary<string, Tag>(StringComparer.OrdinalIgnoreCase);
        var links = new HashSet<(Tag Child, Tag Parent)>();
        Tag TagFor(string raw)
        {
            var name = TagNames.Clean(raw);
            if (!tags.TryGetValue(name, out var tag)) db.Tags.Add(tags[name] = tag = new Tag { Name = name });
            return tag;
        }
        void Link(string child, IEnumerable<string> parents)
        {
            foreach (var p in parents.Where(p => TagNames.Problem(TagNames.Clean(p)) is null))
                links.Add((TagFor(child), TagFor(p)));
        }

        var total = 0;
        foreach (var file in Directory.GetFiles(decksFolder, "*.json").Order(StringComparer.Ordinal))
        {
            if (Skip.Contains(Path.GetFileName(file))) continue;
            try
            {
                total += AddDeck(db, file, uploadsFolder, TagFor, Link, log);
            }
            catch (Exception e) when (e is JsonException or IOException or InvalidOperationException)
            {
                log.LogWarning("Skipped starter deck {File}: {Error}", Path.GetFileName(file), e.Message);
            }
        }
        await db.SaveChangesAsync();
        db.TagParents.AddRange(links.Where(l => l.Child != l.Parent)
            .Select(l => new TagParent { TagId = l.Child.Id, ParentId = l.Parent.Id }));
        await db.SaveChangesAsync();
        log.LogInformation("Seeded {Count} starter cards from {Folder}.", total, decksFolder);
        return total;
    }

    private static int AddDeck(AppDbContext db, string file, string uploadsFolder,
        Func<string, Tag> tagFor, Action<string, IEnumerable<string>> link, ILogger log)
    {
        var deck = JsonNode.Parse(File.ReadAllText(file))?.AsObject()
            ?? throw new InvalidOperationException("not a JSON object");
        var mainTag = TagNames.Clean(Str(deck["tag"]) ?? Str(deck["category"]));
        if (TagNames.Problem(mainTag) is not null) throw new InvalidOperationException("deck has no \"tag\"");

        link(mainTag, Strings(deck["parents"]).Concat(Str(deck["parent"]) is { } p ? [p] : []));
        tagFor(mainTag);
        if (deck["links"] is JsonObject more)
            foreach (var (child, parents) in more)
                link(child, parents is JsonArray ? Strings(parents) : Str(parents) is { } one ? [one] : []);

        var deckTags = Strings(deck["tags"]).ToList();
        var count = 0;
        foreach (var node in deck["cards"]?.AsArray() ?? [])
        {
            if (node is not JsonObject c || Str(c["answer"]) is not { } answer) continue;
            var question = Str(c["question"]) ?? "";
            var image = CopyImage(Path.GetDirectoryName(file)!, Str(c["image"]), uploadsFolder, log);
            if (question.Length == 0 && image is null) continue;

            var names = new[] { mainTag }.Concat(deckTags).Concat(Strings(c["tags"]))
                .Select(TagNames.Clean).Where(n => TagNames.Problem(n) is null)
                .Distinct(StringComparer.OrdinalIgnoreCase).Take(20).ToList();
            var card = new Card
            {
                Question = question,
                Answer = answer,
                ImagePath = image,
                ImageCredit = Str(c["imageCredit"]),
                InfoUrl = Str(c["infoUrl"]) is { } url && Uri.TryCreate(url, UriKind.Absolute, out var u)
                    && (u.Scheme == "http" || u.Scheme == "https") ? url : null,
                Notes = Strings(c["notes"]).ToList(),
            };
            for (var i = 0; i < names.Count; i++) card.CardTags.Add(new CardTag { Tag = tagFor(names[i]), Position = i });
            db.Cards.Add(card);
            count++;
        }
        log.LogInformation("Starter deck {Tag}: {Count} cards.", mainTag, count);
        return count;
    }

    /// <summary>Copies a deck image (path relative to the deck file) into uploads; null if missing or not an image.</summary>
    private static string? CopyImage(string deckFolder, string? relative, string uploadsFolder, ILogger log)
    {
        if (relative is null) return null;
        var source = Path.GetFullPath(Path.Combine(deckFolder, relative));
        var extension = Path.GetExtension(source).ToLowerInvariant();
        if (!File.Exists(source) || !ImageExtensions.Contains(extension))
        {
            log.LogWarning("Starter deck image not found: {Path}", relative);
            return null;
        }
        var name = $"{Guid.NewGuid():N}{extension}";
        File.Copy(source, Path.Combine(uploadsFolder, name));
        return $"/api/images/{name}";
    }

    private static string? Str(JsonNode? node) =>
        node is JsonValue v && v.TryGetValue<string>(out var s) && !string.IsNullOrWhiteSpace(s) ? s.Trim() : null;

    private static IEnumerable<string> Strings(JsonNode? node) =>
        node is JsonArray a ? a.Select(Str).OfType<string>() : [];
}
