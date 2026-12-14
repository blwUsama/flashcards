using System.Text.Json;
<<<<<<< HEAD
using Flashcards.Api.Endpoints;
=======
using System.Text.Json.Nodes;
>>>>>>> f04d8101480caf1a5885a88ddf3b5f215c3bb9d1
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

<<<<<<< HEAD
/// <summary>One card in a deck file (decks/*.json). Image paths are relative to the deck file.</summary>
public record DeckCard(string? Question, string? Answer, List<string>? Tags = null, List<string>? Notes = null,
    string? InfoUrl = null, string? Image = null, string? ImageCredit = null, List<string>? MoreImages = null);

/// <summary>
/// A deck file, the same format scripts/import_deck.py reads: a main tag ("tag", or "category" in older decks),
/// its parents ("parents", or "parent"), extra tags on every card, more tag links (tag → its parents, a name or a
/// list), and the cards. "seed": false keeps a deck out of the first-run seed (e.g. the example deck).
/// </summary>
public record DeckFile(string? Tag = null, string? Category = null, List<string>? Parents = null, string? Parent = null,
    List<string>? Tags = null, Dictionary<string, JsonElement>? Links = null, bool? Seed = null, List<DeckCard>? Cards = null)
{
    public string? MainTag => Tag ?? Category;
    public List<string> AllParents => Parents ?? (Parent is null ? [] : [Parent]);
}

public record SeedResult(bool Seeded, int Decks, int Cards, List<string> Problems);

/// <summary>
/// Fills an empty database from the deck files in git, so every fresh install starts with the same cards without a
/// hosted database. Never touches a database that already has cards. A deck that can't be read is reported and
/// skipped; the others still load.
/// </summary>
public static class DeckSeeder
{
    private static readonly JsonSerializerOptions Json = new() { PropertyNameCaseInsensitive = true, ReadCommentHandling = JsonCommentHandling.Skip, AllowTrailingCommas = true };

    public static async Task<SeedResult> SeedIfEmptyAsync(AppDbContext db, string decksFolder, string uploadsFolder)
    {
        if (await db.Cards.AnyAsync() || !Directory.Exists(decksFolder))
            return new SeedResult(false, 0, 0, []);

        var problems = new List<string>();
        var seen = new HashSet<(string, string, string)>(); // (main tag, question, answer), ignoring case
        int decks = 0, cards = 0;
        foreach (var path in Directory.GetFiles(decksFolder, "*.json").Order(StringComparer.OrdinalIgnoreCase))
        {
            var name = Path.GetFileName(path);
            try
            {
                var deck = JsonSerializer.Deserialize<DeckFile>(await File.ReadAllTextAsync(path), Json);
                if (deck is null || deck.Seed == false) continue;
                var added = await ImportAsync(db, deck, Path.GetDirectoryName(path)!, uploadsFolder, seen, problems, name);
                decks++;
                cards += added;
            }
            catch (Exception e) when (e is JsonException or IOException or InvalidDataException or DbUpdateException)
            {
                db.ChangeTracker.Clear(); // drop that deck's unsaved cards (tags it already created stay)
                problems.Add($"{name}: skipped ({e.Message})");
            }
        }
        return new SeedResult(true, decks, cards, problems);
    }

    /// <summary>Adds one deck (tags, links, cards); returns how many cards were added.</summary>
    public static async Task<int> ImportAsync(AppDbContext db, DeckFile deck, string deckFolder, string uploadsFolder,
        HashSet<(string, string, string)> seen, List<string> problems, string label)
    {
        var mainName = TagNames.Clean(deck.MainTag);
        if (TagNames.Problem(mainName) is not null) throw new InvalidDataException("the deck needs a \"tag\"");

        var main = await TagAsync(db, mainName);
        foreach (var parent in deck.AllParents) await LinkAsync(db, main, parent, problems, label);
        foreach (var (child, parents) in deck.Links ?? [])
        {
            var tag = await TagAsync(db, child);
            var names = parents.ValueKind == JsonValueKind.Array
                ? parents.EnumerateArray().Select(p => p.GetString()).OfType<string>()
                : parents.ValueKind == JsonValueKind.String ? [parents.GetString()!] : [];
            foreach (var parent in names) await LinkAsync(db, tag, parent, problems, label);
        }

        var added = 0;
        foreach (var c in deck.Cards ?? [])
        {
            var question = c.Question?.Trim() ?? "";
            var answer = c.Answer?.Trim() ?? "";
            if (answer.Length == 0) { problems.Add($"{label}: a card without an answer was skipped"); continue; }
            if (!seen.Add((main.Name.ToLowerInvariant(), question.ToLowerInvariant(), answer.ToLowerInvariant()))) continue;

            var image = c.Image is null ? null : CopyImage(deckFolder, c.Image, uploadsFolder, problems, label);
            if (question.Length == 0 && image is null)
            {
                problems.Add($"{label}: \"{answer}\" has neither a question nor an image, skipped");
                continue;
            }

            var tagNames = new List<string> { main.Name };
            foreach (var t in (deck.Tags ?? []).Concat(c.Tags ?? []).Select(TagNames.Clean))
                if (TagNames.Problem(t) is null && !tagNames.Contains(t, StringComparer.OrdinalIgnoreCase)) tagNames.Add(t);
=======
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
>>>>>>> f04d8101480caf1a5885a88ddf3b5f215c3bb9d1
            var card = new Card
            {
                Question = question,
                Answer = answer,
                ImagePath = image,
<<<<<<< HEAD
                MoreImagePaths = (c.MoreImages ?? []).Select(m => CopyImage(deckFolder, m, uploadsFolder, problems, label))
                    .OfType<string>().ToList(),
                ImageCredit = string.IsNullOrWhiteSpace(c.ImageCredit) ? null : c.ImageCredit.Trim(),
                InfoUrl = IsWebLink(c.InfoUrl) ? c.InfoUrl!.Trim() : null,
                Notes = (c.Notes ?? []).Select(n => n.Trim()).Where(n => n.Length > 0).ToList(),
            };
            for (var i = 0; i < tagNames.Count; i++)
                card.CardTags.Add(new CardTag { Tag = await TagAsync(db, tagNames[i]), Position = i });
            db.Cards.Add(card);
            added++;
        }
        await db.SaveChangesAsync();
        return added;
    }

    /// <summary>The tag with this name, created (and saved, so it has an id) if missing.</summary>
    private static async Task<Tag> TagAsync(AppDbContext db, string name)
    {
        var tag = (await TagNames.ResolveAsync(db, [name], create: true)).FirstOrDefault()
            ?? throw new InvalidDataException($"bad tag name \"{name}\"");
        if (tag.Id == 0) await db.SaveChangesAsync();
        return tag;
    }

    /// <summary>Puts the tag under the parent, unless it's already there or that would make a loop.</summary>
    private static async Task LinkAsync(AppDbContext db, Tag child, string parentName, List<string> problems, string label)
    {
        var parent = await TagAsync(db, TagNames.Clean(parentName));
        if (parent.Id == child.Id) return;
        var links = await TagGraph.LinksAsync(db);
        if (links.Any(l => l.TagId == child.Id && l.ParentId == parent.Id)) return;
        if (TagGraph.WouldCreateCycle(links, child.Id, parent.Id))
        {
            problems.Add($"{label}: \"{child.Name}\" under \"{parent.Name}\" would make a loop, link skipped");
            return;
        }
        db.TagParents.Add(new TagParent { TagId = child.Id, ParentId = parent.Id });
        await db.SaveChangesAsync();
    }

    /// <summary>Copies a deck image into the uploads folder; returns its /api/images path, or null (reported).</summary>
    private static string? CopyImage(string deckFolder, string relative, string uploadsFolder, List<string> problems, string label)
    {
        var source = Path.GetFullPath(Path.Combine(deckFolder, relative));
        var extension = Path.GetExtension(source).ToLowerInvariant();
        if (!File.Exists(source)) { problems.Add($"{label}: image not found: {relative}"); return null; }
        if (!ImageEndpoints.AllowedExtensions.Contains(extension) || new FileInfo(source).Length > ImageEndpoints.MaxBytes)
        {
            problems.Add($"{label}: not a usable image (JPG, PNG, GIF or WebP up to 10 MB): {relative}");
            return null;
        }
        Directory.CreateDirectory(uploadsFolder);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        File.Copy(source, Path.Combine(uploadsFolder, fileName));
        return $"{ImageEndpoints.UrlPrefix}/{fileName}";
    }

    private static bool IsWebLink(string? url) =>
        Uri.TryCreate(url?.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == "http" || uri.Scheme == "https");
=======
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
>>>>>>> f04d8101480caf1a5885a88ddf3b5f215c3bb9d1
}
