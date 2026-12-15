using System.Text.Json;
using Flashcards.Api.Endpoints;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>One card in a deck file (decks/*.json). Image paths are relative to the deck file.</summary>
public record DeckCard(string? Question, string? Answer, List<string>? Tags = null, List<string>? Notes = null,
    string? InfoUrl = null, string? Image = null, string? ImageCredit = null, List<string>? MoreImages = null);

/// <summary>
/// A deck file, the same format scripts/import_deck.py reads: a main tag ("tag", or "category" in older decks),
/// its parents ("parents", or "parent"), extra tags on every card, more tag links (tag → its parents, a name or a
/// list), the cards, and glossary entries for terms its questions use. "seed": false keeps a deck out of the first-run
/// seed (e.g. the example deck).
/// </summary>
public record DeckFile(string? Tag = null, string? Category = null, List<string>? Parents = null, string? Parent = null,
    List<string>? Tags = null, Dictionary<string, JsonElement>? Links = null, bool? Seed = null, List<DeckCard>? Cards = null,
    List<GlossaryInput>? Glossary = null)
{
    public string? MainTag => Tag ?? Category;
    public List<string> AllParents => Parents ?? (Parent is null ? [] : [Parent]);
}

public record SeedResult(bool Seeded, int Decks, int Cards, List<string> Problems, int Terms = 0);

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
        int decks = 0, cards = 0, terms = 0;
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
                terms += await AddGlossaryAsync(db, deck.Glossary, problems, name);
            }
            catch (Exception e) when (e is JsonException or IOException or InvalidDataException or DbUpdateException)
            {
                db.ChangeTracker.Clear(); // drop that deck's unsaved cards (tags it already created stay)
                problems.Add($"{name}: skipped ({e.Message})");
            }
        }
        return new SeedResult(true, decks, cards, problems, terms);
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
            var card = new Card
            {
                Question = question,
                Answer = answer,
                ImagePath = image,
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

    /// <summary>
    /// Fills an empty glossary from the deck files' "glossary" lists, also when the database already has cards (so a
    /// database seeded before the glossary existed gets one). Deck files with "seed": false are skipped.
    /// </summary>
    public static async Task<SeedResult> SeedGlossaryIfEmptyAsync(AppDbContext db, string decksFolder)
    {
        if (await db.Glossary.AnyAsync() || !Directory.Exists(decksFolder)) return new SeedResult(false, 0, 0, []);
        var problems = new List<string>();
        int decks = 0, terms = 0;
        foreach (var path in Directory.GetFiles(decksFolder, "*.json").Order(StringComparer.OrdinalIgnoreCase))
        {
            var name = Path.GetFileName(path);
            try
            {
                var deck = JsonSerializer.Deserialize<DeckFile>(await File.ReadAllTextAsync(path), Json);
                if (deck?.Glossary is not { Count: > 0 } || deck.Seed == false) continue;
                terms += await AddGlossaryAsync(db, deck.Glossary, problems, name);
                decks++;
            }
            catch (Exception e) when (e is JsonException or IOException or DbUpdateException)
            {
                db.ChangeTracker.Clear();
                problems.Add($"{name}: glossary skipped ({e.Message})");
            }
        }
        return new SeedResult(true, decks, 0, problems, terms);
    }

    /// <summary>
    /// Adds the deck's glossary entries that aren't in the glossary yet (the same term in several decks: the first
    /// one wins, and an entry edited in the app is never overwritten). Returns how many were added.
    /// </summary>
    public static async Task<int> AddGlossaryAsync(AppDbContext db, List<GlossaryInput>? entries, List<string> problems, string label)
    {
        var known = (await db.Glossary.Select(g => g.Term).ToListAsync()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var added = 0;
        foreach (var entry in entries ?? [])
        {
            if (GlossaryEndpoints.Validate(entry) is { } errors)
            {
                problems.Add($"{label}: glossary entry \"{entry.Term}\" skipped ({errors.Values.First()[0]})");
                continue;
            }
            if (!known.Add(entry.Term!.Trim())) continue;
            var term = new GlossaryTerm { Term = "", Definition = "" };
            GlossaryEndpoints.Apply(term, entry);
            db.Glossary.Add(term);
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
}
