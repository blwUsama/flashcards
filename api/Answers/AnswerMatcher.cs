using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Flashcards.Api.Answers;

public enum MatchKind { Wrong, Exact, Alternative, WordOrder, Typo }

public record MatchResult(bool Correct, MatchKind Kind, string Canonical);

/// <summary>
/// Forgiving checking of free-text answers. Guess and answer are both reduced to a canonical form, then compared.
/// Pure functions: no database, easy to test. Used by every quiz mode (local and online).
/// </summary>
public static partial class AnswerMatcher
{
    // ---- Canonical form ---------------------------------------------------------------------------------------

    private static readonly Dictionary<char, string> LetterMap = new()
    {
        ['ß'] = "ss", ['æ'] = "ae", ['œ'] = "oe", ['ø'] = "o", ['ł'] = "l", ['đ'] = "d", ['ð'] = "d", ['þ'] = "th", ['ı'] = "i",
    };

    private static readonly Dictionary<string, string> NumberWords = new()
    {
        // English
        ["zero"] = "0", ["one"] = "1", ["two"] = "2", ["three"] = "3", ["four"] = "4", ["five"] = "5", ["six"] = "6",
        ["seven"] = "7", ["eight"] = "8", ["nine"] = "9", ["ten"] = "10", ["eleven"] = "11", ["twelve"] = "12",
        ["thirteen"] = "13", ["fourteen"] = "14", ["fifteen"] = "15", ["sixteen"] = "16", ["seventeen"] = "17",
        ["eighteen"] = "18", ["nineteen"] = "19", ["twenty"] = "20", ["thirty"] = "30", ["forty"] = "40", ["fifty"] = "50",
        ["sixty"] = "60", ["seventy"] = "70", ["eighty"] = "80", ["ninety"] = "90", ["hundred"] = "100",
        ["first"] = "1", ["second"] = "2", ["third"] = "3", ["fourth"] = "4", ["fifth"] = "5", ["sixth"] = "6",
        ["seventh"] = "7", ["eighth"] = "8", ["ninth"] = "9", ["tenth"] = "10",
        // Romanian (accents already removed)
        ["unu"] = "1", ["doi"] = "2", ["doua"] = "2", ["trei"] = "3", ["patru"] = "4", ["cinci"] = "5", ["sase"] = "6",
        ["sapte"] = "7", ["opt"] = "8", ["noua"] = "9", ["zece"] = "10", ["douazeci"] = "20", ["suta"] = "100",
        ["primul"] = "1", ["prima"] = "1", ["doilea"] = "2", ["treilea"] = "3",
    };

    private static readonly HashSet<string> LeadingArticles = ["the", "a", "an", "un", "o"];

    private static readonly Regex Roman = RomanRegex();

    /// <summary>Lowercase, plain letters, digits for numbers, no punctuation or leading article, stemmed words.</summary>
    public static string Canonicalize(string text) => string.Join(' ', Tokens(text));

    public static List<string> Tokens(string text)
    {
        var s = text.Normalize(NormalizationForm.FormKC).ToLowerInvariant();

        // Strip accents: decompose, drop combining marks, map special letters.
        var sb = new StringBuilder(s.Length);
        foreach (var ch in s.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) == UnicodeCategory.NonSpacingMark) continue;
            sb.Append(LetterMap.TryGetValue(ch, out var rep) ? rep : ch.ToString());
        }
        s = sb.ToString();

        s = s.Replace("&", " and ");
        s = ThousandsRegex().Replace(s, "$1");          // 30,000 -> 30000
        s = OrdinalRegex().Replace(s, "$1");            // 2nd -> 2
        s = NonWordRegex().Replace(s, " ");

        var tokens = s.Split(' ', StringSplitOptions.RemoveEmptyEntries).ToList();
        if (tokens.Count > 1 && LeadingArticles.Contains(tokens[0])) tokens.RemoveAt(0);
        return tokens.Select(t => NumberWords.TryGetValue(t, out var n) ? n : StemFully(t)).ToList();
    }

    /// <summary>Applies <see cref="Stem"/> until the word stops changing, so "orasul" and "oras" meet at one root.</summary>
    public static string StemFully(string word)
    {
        for (var i = 0; i < 3; i++)
        {
            var next = Stem(word);
            if (next == word) break;
            word = next;
        }
        return word;
    }

    /// <summary>Light, rule-based lemmatization: English plurals, common Romanian definite-article endings.</summary>
    public static string Stem(string word)
    {
        if (word.Length <= 3 || word.Any(char.IsDigit) || Roman.IsMatch(word)) return word;
        // Romanian definite articles: orasul -> oras, orasului -> oras, cainele -> caine
        if (word.EndsWith("ului") && word.Length > 6) return word[..^4];
        if (word.EndsWith("ul") && word.Length > 5) return word[..^2];
        if (word.EndsWith("le") && word.Length > 6 && "aeiou".Contains(word[^3])) return word[..^2];
        // English plurals: policies -> policy, boxes -> box, mirrors -> mirror (not "glass", "status", "bus")
        if (word.EndsWith("ies") && word.Length > 4) return word[..^3] + "y";
        if (word.EndsWith("es") && (word.EndsWith("ses") || word.EndsWith("xes") || word.EndsWith("zes") || word.EndsWith("ches") || word.EndsWith("shes")))
            return word[..^2];
        if (word.EndsWith('s') && !word.EndsWith("ss") && !word.EndsWith("us") && !word.EndsWith("is")) return word[..^1];
        return word;
    }

    // ---- Matching -------------------------------------------------------------------------------------------------

    /// <summary>
    /// All acceptable forms of an answer: the answer as written, its "/"-separated options, each with and without
    /// (parentheses). A "/" between two digits is part of the answer, not a separator: "51.5.0.0/16", "1/2".
    /// </summary>
    public static List<string> AcceptedAnswers(string answer)
    {
        var forms = new List<string> { answer.Trim() };
        foreach (var raw in OptionSeparator().Split(answer))
        {
            var option = raw.Trim();
            if (option.Length == 0) continue;
            forms.Add(option);
            var inParens = ParensRegex().Matches(option).Select(m => m.Groups[1].Value.Trim()).Where(p => p.Length > 0).ToList();
            if (inParens.Count > 0)
            {
                forms.Add(ParensRegex().Replace(option, " ").Trim());
                forms.AddRange(inParens);
            }
        }
        return forms.Distinct().ToList();
    }

    public static MatchResult Match(string guess, string answer)
    {
        var g = Tokens(guess);
        var canonicalGuess = string.Join(' ', g);
        if (g.Count == 0) return new(false, MatchKind.Wrong, canonicalGuess);

        var forms = AcceptedAnswers(answer);
        MatchResult? best = null;
        for (var i = 0; i < forms.Count; i++)
        {
            var kind = Compare(g, Tokens(forms[i]));
            if (kind == MatchKind.Wrong) continue;
            if (i > 0 && kind == MatchKind.Exact) kind = MatchKind.Alternative;
            if (best is null || Rank(kind) < Rank(best.Kind)) best = new(true, kind, canonicalGuess);
        }
        return best ?? new(false, MatchKind.Wrong, canonicalGuess);
    }

    public static bool IsCorrect(string guess, string answer) => Match(guess, answer).Correct;

    private static int Rank(MatchKind k) => k switch
    {
        MatchKind.Exact => 0, MatchKind.Alternative => 1, MatchKind.WordOrder => 2, MatchKind.Typo => 3, _ => 9,
    };

    private static MatchKind Compare(List<string> guess, List<string> answer)
    {
        if (answer.Count == 0) return MatchKind.Wrong;
        var g = string.Join(' ', guess);
        var a = string.Join(' ', answer);
        if (g == a) return MatchKind.Exact;

        // Numbers (digits and Roman numerals) must match exactly.
        if (!NumberTokens(guess).SequenceEqual(NumberTokens(answer))) return MatchKind.Wrong;

        if (guess.Count == answer.Count && guess.Order().SequenceEqual(answer.Order())) return MatchKind.WordOrder;

        var allowed = a.Length <= 3 ? 0 : a.Length <= 6 ? 1 : 2;
        if (Levenshtein(g, a) <= allowed) return MatchKind.Typo;
        // Same words in another order, each with a small typo.
        if (guess.Count == answer.Count && guess.Count > 1 &&
            string.Join(' ', guess.Order()) is var gs && Levenshtein(gs, string.Join(' ', answer.Order())) <= allowed)
            return MatchKind.Typo;
        return MatchKind.Wrong;
    }

    private static IEnumerable<string> NumberTokens(List<string> tokens) =>
        tokens.Where(t => t.All(char.IsDigit) || Roman.IsMatch(t)).Order();

    public static int Levenshtein(string a, string b)
    {
        var prev = Enumerable.Range(0, b.Length + 1).ToArray();
        for (var i = 1; i <= a.Length; i++)
        {
            var cur = new int[b.Length + 1];
            cur[0] = i;
            for (var j = 1; j <= b.Length; j++)
                cur[j] = Math.Min(Math.Min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
            prev = cur;
        }
        return prev[b.Length];
    }

    [GeneratedRegex(@"^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi)$")] private static partial Regex RomanRegex();
    [GeneratedRegex(@"(\d)[,.'](?=\d{3}\b)")] private static partial Regex ThousandsRegex();
    [GeneratedRegex(@"\b(\d+)(st|nd|rd|th)\b")] private static partial Regex OrdinalRegex();
    [GeneratedRegex(@"[^\p{L}\p{N}]+")] private static partial Regex NonWordRegex();
    [GeneratedRegex(@"\(([^)]*)\)")] private static partial Regex ParensRegex();
    /// <summary>A "/" that separates options: any "/" except one with a digit on both sides (CIDR, fractions).</summary>
    [GeneratedRegex(@"(?<!\d)/|/(?!\d)")] private static partial Regex OptionSeparator();
}
