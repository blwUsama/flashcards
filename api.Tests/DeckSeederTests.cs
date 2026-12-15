using Flashcards.Api.Data;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Tests;

/// <summary>Seeding runs against a real (in-memory) SQLite database with every migration applied.</summary>
public sealed class DeckSeederTests : IDisposable
{
    private readonly SqliteConnection connection = new("DataSource=:memory:");
    private readonly AppDbContext db;
    private readonly string root = Directory.CreateTempSubdirectory("flashcards-seed-").FullName;
    private string Decks => Path.Combine(root, "decks");
    private string Uploads => Path.Combine(root, "uploads");

    public DeckSeederTests()
    {
        connection.Open();
        db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connection).Options);
        db.Database.Migrate();
        Directory.CreateDirectory(Decks);
        Directory.CreateDirectory(Path.Combine(root, "media"));
    }

    public void Dispose()
    {
        db.Dispose();
        connection.Dispose();
        Directory.Delete(root, recursive: true);
    }

    private void Deck(string file, string json) => File.WriteAllText(Path.Combine(Decks, file), json);
    private Task<SeedResult> Seed() => DeckSeeder.SeedIfEmptyAsync(db, Decks, Uploads);
    private List<Card> Cards() => db.CardsWithTags().AsNoTracking().ToList();

    [Fact]
    public async Task Seeds_tags_links_and_cards_with_their_tags_in_order()
    {
        Deck("countries.json", """
            { "tag": "Countries", "parents": ["Geography"],
              "links": { "Europe": ["Geography"], "Romania": "Europe" },
              "cards": [
                { "question": "Capital Bucharest?", "answer": "Romania", "tags": ["Europe", "Romania"],
                  "notes": [" Black Sea coast ", ""], "infoUrl": "https://en.wikipedia.org/wiki/Romania" },
                { "question": "Bad link?", "answer": "X", "infoUrl": "javascript:alert(1)" }
              ] }
            """);

        var result = await Seed();

        Assert.True(result.Seeded);
        Assert.Equal((1, 2), (result.Decks, result.Cards));
        var romania = Cards().Single(c => c.Answer == "Romania");
        Assert.Equal(["Countries", "Europe", "Romania"], romania.Tags);
        Assert.Equal(["Black Sea coast"], romania.Notes);
        Assert.Equal("https://en.wikipedia.org/wiki/Romania", romania.InfoUrl);
        Assert.Null(Cards().Single(c => c.Answer == "X").InfoUrl); // only http(s) links

        // Romania → Europe → Geography: studying Geography includes the card through its grandparent.
        var ids = db.Tags.ToDictionary(t => t.Name, t => t.Id);
        Assert.Contains(ids["Romania"], TagGraph.Descendants(await TagGraph.LinksAsync(db), ids["Geography"]));
    }

    [Fact]
    public async Task Copies_deck_images_into_uploads()
    {
        File.WriteAllBytes(Path.Combine(root, "media", "flag.png"), [1, 2, 3]);
        File.WriteAllBytes(Path.Combine(root, "media", "back.jpg"), [4, 5]);
        Deck("flags.json", """
            { "tag": "Flags", "cards": [
              { "question": "Which flag?", "answer": "France", "image": "../media/flag.png",
                "moreImages": ["../media/back.jpg"], "imageCredit": "Drawn locally" },
              { "answer": "No question and a missing image", "image": "../media/nope.png" } ] }
            """);

        var result = await Seed();

        var card = Cards().Single();
        Assert.StartsWith("/api/images/", card.ImagePath);
        Assert.Equal([1, 2, 3], File.ReadAllBytes(Path.Combine(Uploads, Path.GetFileName(card.ImagePath!))));
        Assert.Single(card.MoreImagePaths);
        Assert.Equal("Drawn locally", card.ImageCredit);
        Assert.Contains(result.Problems, p => p.Contains("image not found"));
    }

    [Fact]
    public async Task Never_touches_a_database_that_already_has_cards()
    {
        db.Cards.Add(new Card { Question = "Mine", Answer = "Mine" });
        await db.SaveChangesAsync();
        Deck("countries.json", """{ "tag": "Countries", "cards": [ { "question": "Q", "answer": "A" } ] }""");

        Assert.False((await Seed()).Seeded);
        Assert.Equal(["Mine"], Cards().Select(c => c.Answer));
    }

    [Fact]
    public async Task Skips_opted_out_and_broken_decks_but_loads_the_rest()
    {
        Deck("a-example.json", """{ "category": "Example deck", "seed": false, "cards": [ { "question": "Q", "answer": "A" } ] }""");
        Deck("b-broken.json", "{ this is not json");
        Deck("c-no-tag.json", """{ "cards": [ { "question": "Q", "answer": "A" } ] }""");
        Deck("d-old-format.json", """{ "category": "FSLogix", "parent": "IT administration", "cards": [ { "question": "VHD?", "answer": "Profile Container" } ] }""");

        var result = await Seed();

        Assert.Equal(["Profile Container"], Cards().Select(c => c.Answer));
        Assert.Equal(2, result.Problems.Count(p => p.Contains("skipped")));
        Assert.DoesNotContain(db.Tags, t => t.Name == "Example deck");
        Assert.Contains(db.Tags, t => t.Name == "IT administration");
    }

    [Fact]
    public async Task The_same_card_in_two_decks_with_the_same_main_tag_is_added_once()
    {
        Deck("flags.json", """{ "tag": "Flags", "cards": [ { "question": "Which flag?", "answer": "France" } ] }""");
        Deck("flags-exported.json", """{ "tag": "flags", "cards": [ { "question": "which flag?", "answer": "FRANCE" }, { "question": "Which flag?", "answer": "Chile" } ] }""");

        await Seed();

        // Decks load A–Z by file name and the first copy wins ("flags-exported" sorts before "flags.json").
        Assert.Equal(["chile", "france"], Cards().Select(c => c.Answer.ToLowerInvariant()).Order());
    }

    [Fact]
    public async Task A_link_that_would_make_a_loop_is_skipped_not_fatal()
    {
        Deck("loop.json", """{ "tag": "A", "parents": ["B"], "links": { "B": ["A"] }, "cards": [ { "question": "Q", "answer": "A1" } ] }""");

        var result = await Seed();

        Assert.Single(Cards());
        Assert.Contains(result.Problems, p => p.Contains("loop"));
        Assert.Single(db.TagParents);
    }

    [Fact]
    public async Task Seeds_the_glossary_with_the_cards_first_copy_of_a_term_wins()
    {
        Deck("a.json", """
            { "tag": "AVD", "cards": [ { "question": "What is a host pool?", "answer": "VMs" } ],
              "glossary": [
                { "term": " Host pool ", "aliases": ["host pools", "", "HOST POOL"], "definition": " A group of VMs. ",
                  "infoUrl": "https://learn.microsoft.com/azure/virtual-desktop/terminology" },
                { "term": "Bad", "definition": "" },
                { "term": "Bad link", "definition": "x", "infoUrl": "javascript:alert(1)" } ] }
            """);
        Deck("b.json", """{ "tag": "More", "cards": [], "glossary": [ { "term": "host pool", "definition": "Other." } ] }""");

        var result = await Seed();

        Assert.Equal(1, result.Terms);
        var term = Assert.Single(db.Glossary.AsNoTracking());
        Assert.Equal(("Host pool", "A group of VMs."), (term.Term, term.Definition));
        Assert.Equal(["host pools"], term.Aliases); // blanks and the term itself dropped
        Assert.Equal(2, result.Problems.Count(p => p.Contains("glossary entry")));
    }

    [Fact]
    public async Task An_empty_glossary_is_filled_even_when_the_database_has_cards()
    {
        db.Cards.Add(new Card { Question = "Old", Answer = "Card" });
        await db.SaveChangesAsync();
        Deck("a.json", """{ "tag": "AVD", "cards": [], "glossary": [ { "term": "Gateway", "definition": "Relays traffic." } ] }""");
        Deck("example.json", """{ "tag": "Example", "seed": false, "cards": [], "glossary": [ { "term": "Sample", "definition": "x" } ] }""");

        Assert.False((await Seed()).Seeded); // cards exist: no card seed
        var result = await DeckSeeder.SeedGlossaryIfEmptyAsync(db, Decks);

        Assert.Equal(1, result.Terms);
        Assert.Equal(["Gateway"], db.Glossary.Select(g => g.Term));

        // Once it has entries it's left alone, so edits and deletions in the app stick.
        db.Glossary.Single().Definition = "Edited.";
        await db.SaveChangesAsync();
        Assert.False((await DeckSeeder.SeedGlossaryIfEmptyAsync(db, Decks)).Seeded);
        Assert.Equal("Edited.", db.Glossary.AsNoTracking().Single().Definition);
    }
}
