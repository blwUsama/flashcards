using Flashcards.Api.Data;

namespace Flashcards.Api.Tests;

public class TagGraphTests
{
    // Several parents per tag (a graph, not a tree):
    //
    //   Vehicles (1)        Made in Romania (4)
    //       │                 │            │
    //    Cars (2) ────────────┤        Parts (5)
    //       │                 │
    //    Dacia (3) ───────────┘
    //   Birds (6)
    private static readonly TagParent[] Links =
    [
        new() { TagId = 2, ParentId = 1 },
        new() { TagId = 3, ParentId = 2 },
        new() { TagId = 3, ParentId = 4 },
        new() { TagId = 5, ParentId = 4 },
    ];

    [Fact]
    public void Grandparent_includes_children_and_grandchildren()
    {
        Assert.Equal([1, 2, 3], TagGraph.Descendants(Links, 1).Order());
    }

    [Fact]
    public void A_tag_with_two_parents_is_found_under_both()
    {
        Assert.Contains(3, TagGraph.Descendants(Links, 1));
        Assert.Contains(3, TagGraph.Descendants(Links, 4));
        Assert.Equal([3, 4, 5], TagGraph.Descendants(Links, 4).Order());
    }

    [Fact]
    public void Ancestors_follow_every_parent()
    {
        Assert.Equal([1, 2, 3, 4], TagGraph.Ancestors(Links, 3).Order());
        Assert.Equal([6], TagGraph.Ancestors(Links, 6));
    }

    [Fact]
    public void Inserting_a_tag_in_the_middle_of_a_chain_keeps_the_grandparent()
    {
        // Before: Dacia → Vehicles. Insert Cars between them: Cars → Vehicles, Dacia → Cars.
        TagParent[] before = [new() { TagId = 3, ParentId = 1 }];
        TagParent[] after = [new() { TagId = 2, ParentId = 1 }, new() { TagId = 3, ParentId = 2 }];
        Assert.Contains(3, TagGraph.Descendants(before, 1));
        Assert.Contains(3, TagGraph.Descendants(after, 1));
        Assert.Contains(3, TagGraph.Descendants(after, 2));
    }

    [Fact]
    public void Linking_under_itself_or_a_descendant_is_a_cycle()
    {
        Assert.True(TagGraph.WouldCreateCycle(Links, 1, 3));  // Vehicles under Dacia
        Assert.True(TagGraph.WouldCreateCycle(Links, 2, 2));  // Cars under itself
        Assert.False(TagGraph.WouldCreateCycle(Links, 3, 6)); // Dacia also under Birds: odd, but no loop
        Assert.False(TagGraph.WouldCreateCycle(Links, 6, 1));
    }

    [Fact]
    public void A_loop_in_bad_data_does_not_hang()
    {
        TagParent[] loop = [new() { TagId = 1, ParentId = 2 }, new() { TagId = 2, ParentId = 1 }];
        Assert.Equal([1, 2], TagGraph.Descendants(loop, 1).Order());
        Assert.Equal([1, 2], TagGraph.Ancestors(loop, 1).Order());
    }

    [Fact]
    public void Match_all_needs_every_selected_tag_match_any_needs_one()
    {
        var carsAndRomania = TagGraph.ExpandSelection(Links, [2, 4]);
        Assert.True(TagGraph.Matches([3], carsAndRomania, matchAny: false));  // a Dacia is both
        Assert.False(TagGraph.Matches([5], carsAndRomania, matchAny: false)); // a part is only Romanian
        Assert.True(TagGraph.Matches([5], carsAndRomania, matchAny: true));
        Assert.False(TagGraph.Matches([6], carsAndRomania, matchAny: true));
    }

    [Fact]
    public void No_selection_matches_everything_even_untagged_cards()
    {
        Assert.True(TagGraph.Matches([], [], matchAny: false));
        Assert.False(TagGraph.Matches([], TagGraph.ExpandSelection(Links, [1]), matchAny: true));
    }
}
