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
using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
    // A brand-new database gets the starter decks from decks/*.json (Famous people, IT administration, ...).
    if (app.Configuration.GetValue("Seed:Enabled", true))
    {
        var root = app.Environment.ContentRootPath;
        await DeckSeeder.SeedIfEmptyAsync(db,
            Path.GetFullPath(Path.Combine(root, app.Configuration["Seed:DecksPath"] ?? "../decks")),
            Path.Combine(root, app.Configuration["Uploads:Path"] ?? "uploads"),
            app.Logger);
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
app.MapHub<MatchHub>("/hubs/match");

app.Run();
