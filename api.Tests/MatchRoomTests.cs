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
            var code = rooms.Create(Petru, null).Code;
            Assert.Matches("^[A-HJ-NP-Z]{6}$", code);
        }
    }

    [Fact]
    public void Codes_are_found_case_insensitively()
    {
        var rooms = new MatchRooms();
        var room = rooms.Create(Petru, null);
        Assert.Same(room, rooms.Get(" " + room.Code.ToLowerInvariant() + " "));
        Assert.Throws<MatchException>(() => rooms.Get("NOPE00"));
    }

    [Fact]
    public void The_tag_filter_is_kept_and_shown_to_both_players()
    {
        var room = new MatchRooms().Create(Petru, 10, ["Flags", "Europe"], matchAny: true);
        var state = room.State();
        Assert.Equal(["Flags", "Europe"], state.Tags);
        Assert.True(state.MatchAny);
        Assert.Empty(new MatchRooms().Create(Petru, null).State().Tags);
    }

    [Fact]
    public void Second_player_joins_third_is_turned_away()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        var e = Assert.Throws<MatchException>(() => room.Join(Third));
        Assert.Equal("This match is full.", e.Message);
        Assert.Equal(["Petru", "Ana"], room.State().Players.Select(p => p.Name));
    }

    [Fact]
    public void Rejoining_is_allowed_and_does_not_duplicate()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        room.Join(Ana);
        Assert.Equal(2, room.Players.Count);
    }

    [Fact]
    public void Connected_flag_follows_connections()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        room.Connect("c1", 1);
        room.Connect("c2", 2);
        room.Disconnect("c2");
        Assert.Equal([true, false], room.State().Players.Select(p => p.Connected));
    }

    [Fact]
    public void Guest_leaving_frees_the_slot_host_leaving_closes_the_room()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        Assert.False(room.Leave(2));
        Assert.Single(room.Players);
        room.Join(Third);
        Assert.True(room.Leave(1));
    }
}

public class MatchPlayTests
{
    private static readonly MatchPlayer Petru = new(1, "Petru");
    private static readonly MatchPlayer Ana = new(2, "Ana");

    private static MatchCard Card(int id, string answer) => new(id, $"Q{id}", answer, null, [], null, null, ["note"]);

    private static MatchRoom ReadyRoom()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        room.Connect("c1", 1);
        room.Connect("c2", 2);
        return room;
    }

    [Fact]
    public void Only_the_host_starts_and_only_with_both_players_connected()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Connect("c1", 1);
        Assert.Equal("Wait for the second player to join.", Assert.Throws<MatchException>(() => room.Start(1, [Card(1, "A"), Card(2, "B")])).Message);
        room.Join(Ana);
        room.Connect("c2", 2);
        Assert.Equal("Only the host can start the match.", Assert.Throws<MatchException>(() => room.Start(2, [Card(1, "A"), Card(2, "B")])).Message);
        room.Start(1, [Card(1, "A"), Card(2, "B"), Card(3, "C")]);
        Assert.Equal(MatchStatus.Playing, room.Status);
        Assert.Equal(2, room.State().Total); // odd deck trimmed so both get the same number of turns
    }

    [Fact]
    public void The_answer_is_hidden_until_revealed()
    {
        var room = ReadyRoom();
        room.Start(1, [Card(1, "Bucharest"), Card(2, "Logan")]);
        var before = room.State();
        Assert.NotNull(before.Card);
        Assert.Null(before.Reveal);
        Assert.DoesNotContain("Bucharest", System.Text.Json.JsonSerializer.Serialize(before));
    }

    [Fact]
    public void Turns_alternate_scores_count_and_winner_is_decided()
    {
        var room = ReadyRoom();
        room.Start(1, [Card(1, "București"), Card(2, "Logan")]);
        Assert.Equal(1, room.State().TurnPlayerId);
        Assert.Equal("It's not your turn.", Assert.Throws<MatchException>(() => room.Answer(2, "x")).Message);

        var first = room.Answer(1, "bucuresti"); // matcher: no accents → right
        Assert.True(first.Correct);
        Assert.Equal("București", room.State().Reveal!.Answer);
        Assert.Throws<MatchException>(() => room.Answer(1, "again"));
        Assert.False(room.Next(2)); // either player may move on

        Assert.Equal(2, room.State().TurnPlayerId);
        Assert.False(room.Answer(2, null).Correct); // gave up
        Assert.True(room.Next(1));

        var end = room.State();
        Assert.Equal(MatchStatus.Finished, end.Status);
        Assert.Equal([1, 0], end.Players.Select(p => p.Score));
        Assert.Equal(1, end.WinnerId);
    }

    [Fact]
    public void Next_needs_an_answer_first()
    {
        var room = ReadyRoom();
        room.Start(1, [Card(1, "A"), Card(2, "B")]);
        Assert.Equal("Answer the card first.", Assert.Throws<MatchException>(() => room.Next(1)).Message);
    }

    [Fact]
    public void Players_chat_in_their_room_and_everyone_sees_it_in_the_state()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        room.Say(1, "  hi Ana  ");
        room.Say(2, "hello!");
        Assert.Equal([(1, "Petru", "hi Ana"), (2, "Ana", "hello!")],
            room.State().Chat.Select(m => (m.Id, m.Name, m.Text)));
    }

    [Fact]
    public void Chat_refuses_empty_too_long_and_outsiders()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        Assert.Equal("Type a message first.", Assert.Throws<MatchException>(() => room.Say(1, "   ")).Message);
        Assert.Throws<MatchException>(() => room.Say(1, new string('a', MatchRoom.MaxChatLength + 1)));
        Assert.Equal("You're not in this match.", Assert.Throws<MatchException>(() => room.Say(3, "hi")).Message);
        Assert.Empty(room.State().Chat);
        room.Say(1, new string('a', MatchRoom.MaxChatLength)); // exactly the limit is fine
    }

    [Fact]
    public void Chat_keeps_the_newest_messages_and_survives_the_match_start()
    {
        var room = new MatchRoom("ABCDEF", Petru, null);
        room.Join(Ana);
        for (var i = 1; i <= MatchRoom.ChatHistory + 5; i++) room.Say(1, $"m{i}");
        var chat = room.State().Chat;
        Assert.Equal(MatchRoom.ChatHistory, chat.Count);
        Assert.Equal("m6", chat[0].Text);
        Assert.Equal(MatchRoom.ChatHistory + 5, chat[^1].Id);

        room.Connect("c1", 1);
        room.Connect("c2", 2);
        room.Start(1, [new MatchCard(1, "Q1", "A1", null, [], null, null, []), new MatchCard(2, "Q2", "A2", null, [], null, null, [])]);
        room.Say(2, "good luck");
        Assert.Equal("good luck", room.State().Chat[^1].Text);
    }
}
