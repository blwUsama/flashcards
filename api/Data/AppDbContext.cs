using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace Flashcards.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Card> Cards => Set<Card>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Player> Players => Set<Player>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Deleting a category is refused while it still has cards or subcategories (checked in the API),
        // so the database should never cascade-delete anything.
        modelBuilder.Entity<Card>()
            .HasOne<Category>().WithMany().HasForeignKey(c => c.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);
        modelBuilder.Entity<Category>()
            .HasOne(c => c.Parent).WithMany().HasForeignKey(c => c.ParentId)
            .OnDelete(DeleteBehavior.Restrict);
        // Names are unique among siblings.
        modelBuilder.Entity<Category>().HasIndex(c => new { c.ParentId, c.Name }).IsUnique();
        modelBuilder.Entity<Player>().HasIndex(p => p.Name).IsUnique();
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
