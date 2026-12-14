using Flashcards.Api.Answers;

namespace Flashcards.Api.Tests;

public class AnswerMatcherTests
{
    [Theory]
    [InlineData("  albert   EINSTEIN ", "Albert Einstein")]
    [InlineData("Bucuresti", "București")]
    [InlineData("frida-kahlo!", "Frida Kahlo")]
    [InlineData("European robin", "The European robin")]
    [InlineData("Strasse", "Straße")]
    [InlineData("Ｖｈｄｘ", "VHDX")]                     // full-width letters (NFKC)
    [InlineData("Simon and Garfunkel", "Simon & Garfunkel")]
    public void Ignores_case_accents_punctuation_articles_and_unicode_variants(string guess, string answer) =>
        Assert.True(AnswerMatcher.IsCorrect(guess, answer));

    [Theory]
    [InlineData("two", "2")]
    [InlineData("doi", "2")]
    [InlineData("three-way mirror", "Three-way mirror")]
    [InlineData("3 way mirror", "Three-way mirror")]
    [InlineData("2nd", "second")]
    [InlineData("30,000", "30000")]
    public void Number_words_ordinals_and_separators_become_digits(string guess, string answer) =>
        Assert.True(AnswerMatcher.IsCorrect(guess, answer));

    [Theory]
    [InlineData("Queen Elizabeth I", "Queen Elizabeth II")]
    [InlineData("3000", "30000")]
    [InlineData("four", "2 TB")]
    public void Numbers_must_match_exactly(string guess, string answer) =>
        Assert.False(AnswerMatcher.IsCorrect(guess, answer));

    [Theory]
    [InlineData("Two-way mirrors", "Two-way mirror")]
    [InlineData("policy", "Policies")]
    [InlineData("boxes", "box")]
    [InlineData("orasul", "oras")]
    [InlineData("cainele", "caine")]
    public void Light_lemmatization_matches_plurals_and_romanian_articles(string guess, string answer) =>
        Assert.True(AnswerMatcher.IsCorrect(guess, answer));

    [Theory]
    [InlineData("glass")]
    [InlineData("status")]
    [InlineData("analysis")]
    [InlineData("gas")]
    public void Stemming_leaves_words_that_only_look_plural_alone(string word) =>
        Assert.Equal(word, AnswerMatcher.StemFully(word));

    [Fact]
    public void Word_order_does_not_matter()
    {
        var result = AnswerMatcher.Match("Einstein Albert", "Albert Einstein");
        Assert.True(result.Correct);
        Assert.Equal(MatchKind.WordOrder, result.Kind);
    }

    [Theory]
    [InlineData("Albert Einstien", "Albert Einstein", true)]
    [InlineData("Lgan", "Logan", true)]
    [InlineData("Lg", "Logan", false)]
    [InlineData("VHX", "VHD", false)]
    [InlineData("NFS", "ReFS", false)]
    public void Small_typos_allowed_by_length(string guess, string answer, bool expected) =>
        Assert.Equal(expected, AnswerMatcher.IsCorrect(guess, answer));

    [Fact]
    public void Alternatives_and_parentheses()
    {
        Assert.Equal(["Bucharest (București)", "Bucharest", "București"], AnswerMatcher.AcceptedAnswers("Bucharest (București)"));
        Assert.Equal(MatchKind.Alternative, AnswerMatcher.Match("bucuresti", "Bucharest (București)").Kind);
        Assert.True(AnswerMatcher.IsCorrect("VHDX", "VHD / VHDX"));
        Assert.True(AnswerMatcher.IsCorrect("programdata fslogix logs", @"%ProgramData%\FSLogix\Logs"));
    }

    [Fact]
    public void A_slash_between_digits_is_part_of_the_answer()
    {
        // CIDR ranges and fractions aren't options: "51.5.0.0/16" must not become "51.5.0.0" or "16".
        Assert.True(AnswerMatcher.IsCorrect("51.5.0.0/16", "51.5.0.0/16"));
        Assert.False(AnswerMatcher.IsCorrect("16", "51.5.0.0/16"));
        Assert.False(AnswerMatcher.IsCorrect("51.5.0.0", "51.5.0.0/16"));
        Assert.True(AnswerMatcher.IsCorrect("1/2", "1/2"));
        // A "/" next to letters still separates options, and the whole answer as written always counts.
        Assert.True(AnswerMatcher.IsCorrect("UDP", "TCP/UDP"));
        Assert.True(AnswerMatcher.IsCorrect("TCP/UDP", "TCP/UDP"));
        Assert.True(AnswerMatcher.IsCorrect("VHD / VHDX", "VHD / VHDX"));
    }

    [Fact]
    public void Empty_guess_is_wrong()
    {
        Assert.False(AnswerMatcher.IsCorrect("", "Logan"));
        Assert.False(AnswerMatcher.IsCorrect("  !! ", "Logan"));
    }

    [Fact]
    public void Canonical_form_example() =>
        Assert.Equal("dacia logan 2004", AnswerMatcher.Canonicalize("The Dacia Logans, 2004!"));
}
