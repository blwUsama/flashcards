using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace Flashcards.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Card> Cards => Set<Card>();
    public DbSet<Player> Players => Set<Player>();
    public DbSet<Attempt> Attempts => Set<Attempt>();
    public DbSet<Game> Games => Set<Game>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<TagParent> TagParents => Set<TagParent>();
    public DbSet<CardTag> CardTags => Set<CardTag>();
    public DbSet<GlossaryTerm> Glossary => Set<GlossaryTerm>();

    /// <summary>Cards with their tags loaded (so Card.Tags is filled in).</summary>
    public IQueryable<Card> CardsWithTags() => Cards.Include(c => c.CardTags).ThenInclude(ct => ct.Tag);

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Tag names are unique ignoring case (SQLite NOCASE: ASCII letters only; the API also checks).
        modelBuilder.Entity<Tag>().Property(t => t.Name).UseCollation("NOCASE");
        modelBuilder.Entity<Tag>().HasIndex(t => t.Name).IsUnique();
        // Direct links narrower → broader. Deleting a tag removes its links (the API reconnects its children first).
        modelBuilder.Entity<TagParent>().HasKey(l => new { l.TagId, l.ParentId });
        modelBuilder.Entity<TagParent>().HasOne<Tag>().WithMany().HasForeignKey(l => l.TagId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<TagParent>().HasOne<Tag>().WithMany().HasForeignKey(l => l.ParentId)
            .OnDelete(DeleteBehavior.Cascade);
        // A card's tags; deleting the card or the tag removes the link, never the other side.
        modelBuilder.Entity<CardTag>().HasKey(ct => new { ct.CardId, ct.TagId });
        modelBuilder.Entity<CardTag>().HasOne<Card>().WithMany(c => c.CardTags).HasForeignKey(ct => ct.CardId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<CardTag>().HasOne(ct => ct.Tag).WithMany().HasForeignKey(ct => ct.TagId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<GlossaryTerm>().Property(g => g.Term).UseCollation("NOCASE");
        modelBuilder.Entity<GlossaryTerm>().HasIndex(g => g.Term).IsUnique();

        modelBuilder.Entity<Player>().HasIndex(p => p.Name).IsUnique();
        // Attempts belong to a player and a card; deleting either deletes its attempts.
        modelBuilder.Entity<Attempt>().HasOne<Player>().WithMany().HasForeignKey(a => a.PlayerId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Attempt>().HasOne<Card>().WithMany().HasForeignKey(a => a.CardId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Attempt>().Property(a => a.Mode).HasConversion<string>();

        modelBuilder.Entity<Game>().Property(g => g.Mode).HasConversion<string>();
        modelBuilder.Entity<GamePlayer>().HasKey(gp => new { gp.GameId, gp.PlayerId });
        modelBuilder.Entity<Game>().HasMany(g => g.Players).WithOne().HasForeignKey(gp => gp.GameId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<GamePlayer>().HasOne<Player>().WithMany().HasForeignKey(gp => gp.PlayerId)
            .OnDelete(DeleteBehavior.Cascade);
        modelBuilder.Entity<Attempt>().HasOne<Game>().WithMany().HasForeignKey(a => a.GameId)
            .OnDelete(DeleteBehavior.SetNull);
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // SQLite has no time zones: store every DateTime as UTC and read it back marked as UTC.
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
    }
}

public class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    v => v.Kind == DateTimeKind.Utc ? v : v.ToUniversalTime(),
    v => DateTime.SpecifyKind(v, DateTimeKind.Utc));
