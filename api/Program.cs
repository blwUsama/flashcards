using System.Text.Json;
using System.Text.Json.Serialization;
using Flashcards.Api.Data;
using Flashcards.Api.Endpoints;
using Flashcards.Api.Matches;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();
// Enums as strings in JSON, e.g. { "rating": "good" }.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false)));
builder.Services.AddSingleton<MatchRooms>();
builder.Services.AddSignalR()
    .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(
        new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false)));
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlite(builder.Configuration.GetConnectionString("Default")));

var app = builder.Build();

// Create the database / apply pending migrations on startup (fine for a local, single-user app).
// A database without cards is then filled from the deck files in git (config "Seed:DecksPath", default ../decks;
// "Seed:Enabled": false turns it off), so every fresh install starts with the same cards. An empty glossary is filled
// from the same files, also in a database that already has cards.
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
    if (app.Configuration.GetValue("Seed:Enabled", true))
    {
        var decks = Path.GetFullPath(Path.Combine(app.Environment.ContentRootPath, app.Configuration["Seed:DecksPath"] ?? "../decks"));
        var seed = await DeckSeeder.SeedIfEmptyAsync(db, decks, ImageEndpoints.UploadsFolder(app.Environment, app.Configuration));
        if (seed.Seeded) app.Logger.LogInformation("Seeded an empty database: {Cards} cards from {Decks} decks in {Folder}", seed.Cards, seed.Decks, decks);
        foreach (var problem in seed.Problems) app.Logger.LogWarning("Seed: {Problem}", problem);
        var glossary = await DeckSeeder.SeedGlossaryIfEmptyAsync(db, decks);
        if (glossary.Terms > 0) app.Logger.LogInformation("Filled the empty glossary: {Terms} terms from {Decks} decks", glossary.Terms, glossary.Decks);
        foreach (var problem in glossary.Problems) app.Logger.LogWarning("Glossary: {Problem}", problem);
    }
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/api/health", () => "ok");
app.MapCardEndpoints();
app.MapQuizEndpoints();
app.MapImageEndpoints();
app.MapTagEndpoints();
app.MapPlayerEndpoints();
app.MapAttemptEndpoints();
app.MapGameEndpoints();
app.MapStatsEndpoints();
app.MapGlossaryEndpoints();
app.MapHub<MatchHub>("/hubs/match");

app.Run();
