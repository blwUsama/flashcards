using Flashcards.Api.Data;

namespace Flashcards.Api.Tests;

public class TagNamesTests
{
    [Theory]
    [InlineData("  Made   in\tRomania ", "Made in Romania")]
    [InlineData("Dacia", "Dacia")]
    [InlineData("   ", "")]
    [InlineData(null, "")]
    public void Clean_trims_and_collapses_spaces(string? raw, string expected)
    {
        Assert.Equal(expected, TagNames.Clean(raw));
    }

    [Fact]
    public void Empty_or_too_long_names_are_refused()
    {
        Assert.NotNull(TagNames.Problem(""));
        Assert.NotNull(TagNames.Problem(new string('a', TagNames.MaxLength + 1)));
        Assert.Null(TagNames.Problem("Flags of the world"));
    }
}
