using Flashcards.Api.Data;
using Flashcards.Api.Endpoints;

namespace Flashcards.Api.Tests;

public class GlossaryTests
{
    [Theory]
    [InlineData("", "def", null, "term")]
    [InlineData("Term", "  ", null, "definition")]
    [InlineData("Term", "def", "ftp://x", "infoUrl")]
    public void Rejects_a_missing_term_or_definition_and_non_web_links(string term, string definition, string? url, string field)
    {
        var errors = GlossaryEndpoints.Validate(new GlossaryInput(term, definition, InfoUrl: url));
        Assert.NotNull(errors);
        Assert.Contains(field, errors.Keys);
    }

    [Fact]
    public void Accepts_a_minimal_entry_and_cleans_it()
    {
        var input = new GlossaryInput(" STUN ", " Tells a device its public address. ", [" stun server ", "Stun", "", "STUN server"], " ");
        Assert.Null(GlossaryEndpoints.Validate(input));

        var term = new GlossaryTerm { Term = "", Definition = "" };
        GlossaryEndpoints.Apply(term, input);

        Assert.Equal("STUN", term.Term);
        Assert.Equal("Tells a device its public address.", term.Definition);
        Assert.Equal(["stun server"], term.Aliases);
        Assert.Null(term.InfoUrl);
    }
}
