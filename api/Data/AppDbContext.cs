using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Card> Cards => Set<Card>();
}
