using Flashcards.Api.Matches;

namespace Flashcards.Api.Tests;

public class MatchRoomTests
{
    private static readonly MatchPlayer Petru = new(1, "Petru");
    private static readonly MatchPlayer Ana = new(2, "Ana");
    private static readonly MatchPlayer Third = new(3, "Third");

    [Fact]
    public void Codes_are_six_letters_without_look_alikes()
    {
        var rooms = new MatchRooms();
        for (var i = 0; i < 200; i++)
        {
            var code = rooms.Create(Petru, null, null).Code;
            Assert.Matches("^[A-HJ-NP-Z]{6}$", code);
        }
    }

    [Fact]
    public void Codes_are_found_case_insensitively()
    {
        var rooms = new MatchRooms();
        var room = rooms.Create(Petru, null, null);
        Assert.Same(room, rooms.Get(" " + room.Code.ToLowerInvariant() + " "));
        Assert.Throws<MatchException>(() => rooms.Get("NOPE00"));
    }

    [Fact]
    public void Second_player_joins_third_is_turned_away()
    {
        var room = new MatchRoom("ABCDEF", Petru, null, null);
        room.Join(Ana);
        var e = Assert.Throws<MatchException>(() => room.Join(Third));
        Assert.Equal("This match is full.", e.Message);
        Assert.Equal(["Petru", "Ana"], room.State().Players.Select(p => p.Name));
    }

    [Fact]
    public void Rejoining_is_allowed_and_does_not_duplicate()
    {
        var room = new MatchRoom("ABCDEF", Petru, null, null);
        room.Join(Ana);
        room.Join(Ana);
        Assert.Equal(2, room.Players.Count);
    }

    [Fact]
    public void Connected_flag_follows_connections()
    {
        var room = new MatchRoom("ABCDEF", Petru, null, null);
        room.Join(Ana);
        room.Connect("c1", 1);
        room.Connect("c2", 2);
        room.Disconnect("c2");
        Assert.Equal([true, false], room.State().Players.Select(p => p.Connected));
    }

    [Fact]
    public void Guest_leaving_frees_the_slot_host_leaving_closes_the_room()
    {
        var room = new MatchRoom("ABCDEF", Petru, null, null);
        room.Join(Ana);
        Assert.False(room.Leave(2));
        Assert.Single(room.Players);
        room.Join(Third);
        Assert.True(room.Leave(1));
    }
}
