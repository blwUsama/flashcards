using Flashcards.Api.Data;

namespace Flashcards.Api.Tests;

public class CategoryTreeTests
{
    // Vehicles ─┬─ Cars ── Dacia
    //           └─ Bikes
    // Birds
    private static readonly Category[] Categories =
    [
        new() { Id = 1, Name = "Vehicles" },
        new() { Id = 2, Name = "Cars", ParentId = 1 },
        new() { Id = 3, Name = "Dacia", ParentId = 2 },
        new() { Id = 4, Name = "Bikes", ParentId = 1 },
        new() { Id = 5, Name = "Birds" },
    ];

    [Fact]
    public void Parent_includes_children_and_grandchildren()
    {
        Assert.Equal([1, 2, 3, 4], CategoryTree.SubtreeIds(Categories, 1).Order());
    }

    [Fact]
    public void Middle_category_includes_only_what_is_below_it()
    {
        Assert.Equal([2, 3], CategoryTree.SubtreeIds(Categories, 2).Order());
    }

    [Fact]
    public void Leaf_is_just_itself()
    {
        Assert.Equal([3], CategoryTree.SubtreeIds(Categories, 3));
        Assert.Equal([5], CategoryTree.SubtreeIds(Categories, 5));
    }

    [Fact]
    public void A_cycle_in_bad_data_does_not_loop_forever()
    {
        Category[] cyclic = [new() { Id = 1, Name = "A", ParentId = 2 }, new() { Id = 2, Name = "B", ParentId = 1 }];
        Assert.Equal([1, 2], CategoryTree.SubtreeIds(cyclic, 1).Order());
    }
}
