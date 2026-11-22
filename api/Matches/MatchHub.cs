using Flashcards.Api.Data;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Matches;

/// <summary>
/// Real-time endpoint for online matches (/hubs/match). Clients call these methods; after every change the
/// room's state is pushed to all its players as "state". Errors reach the caller as a HubException message.
/// </summary>
public class MatchHub(MatchRooms rooms, AppDbContext db) : Hub
{
    private const string RoomKey = "room";

    /// <summary>Connectivity check: returns "pong".</summary>
    public string Ping() => "pong";

    /// <summary>
    /// Creates a room hosted by this player; returns its state (with the code to share). Cards can be limited to a
    /// category and/or tags (each including the tags below it; all of them, or any when matchAny).
    /// </summary>
    public async Task<MatchState> CreateMatch(int playerId, int? categoryId, int? size, string[]? tags, bool matchAny)
    {
        var player = await FindPlayer(playerId);
        if (categoryId is { } cid && await db.Categories.FindAsync(cid) is null) throw new HubException("Category does not exist.");
        var room = rooms.Create(player, categoryId, size is > 0 ? size : null, TagFilter.CleanNames(tags), matchAny);
        return await Enter(room, playerId);
    }

    /// <summary>Joins (or rejoins) a room by code.</summary>
    public async Task<MatchState> JoinMatch(string code, int playerId)
    {
        var player = await FindPlayer(playerId);
        var room = Run(() => rooms.Get(code));
        lock (room) Run(() => room.Join(player));
        return await Enter(room, playerId);
    }

    /// <summary>Host starts: deals the room's category / tags (and everything below), an equal share each, up to its size.</summary>
    public async Task<MatchState> StartMatch()
    {
        var (room, playerId) = Require();
        var query = await TagFilter.ApplyAsync(db.CardsWithTags().AsNoTracking(), db, room.Tags, room.MatchAny);
        if (room.CategoryId is { } cid)
        {
            var ids = await CategoryTree.SubtreeIdsAsync(db, cid);
            query = query.Where(c => c.CategoryId != null && ids.Contains(c.CategoryId.Value));
        }
        var all = await query.ToListAsync();
        // Equal share per main tag, then mixed (same rules as the web quiz).
        var dealt = MatchDeck.Deal(all, c => c.Tags.FirstOrDefault()?.ToLowerInvariant(), room.Size)
            .Select(c => new MatchCard(c.Id, c.Question, c.Answer, c.ImagePath, c.MoreImagePaths, c.ImageCredit, c.InfoUrl, c.Notes))
            .ToList();
        lock (room) Run(() => room.Start(playerId, dealt));

        var game = new Game
        {
            CategoryId = room.CategoryId,
            Tags = room.Tags,
            MatchAny = room.MatchAny,
            Mode = AttemptMode.Practice, // online matches never change the review schedule
            Players = room.Players.Select((p, seat) => new GamePlayer { PlayerId = p.Id, Seat = seat }).ToList(),
        };
        db.Games.Add(game);
        await db.SaveChangesAsync();
        room.GameId = game.Id;
        return await Broadcast(room);
    }

    /// <summary>The turn player answers (empty = gives up). The server judges it and reveals to both.</summary>
    public async Task<MatchState> SubmitAnswer(string? guess)
    {
        var (room, playerId) = Require();
        MatchAnswer answer;
        lock (room) answer = Run(() => room.Answer(playerId, guess));
        db.Attempts.Add(new Attempt
        {
            PlayerId = answer.PlayerId, CardId = answer.CardId, Correct = answer.Correct,
            Mode = AttemptMode.Practice, GameId = room.GameId,
        });
        await db.SaveChangesAsync();
        return await Broadcast(room);
    }

    /// <summary>Either player moves to the next card after the reveal; the last one finishes the match.</summary>
    public async Task<MatchState> NextCard()
    {
        var (room, playerId) = Require();
        bool finished;
        lock (room) finished = Run(() => room.Next(playerId));
        if (finished && room.GameId is { } gameId && await db.Games.FindAsync(gameId) is { } game)
        {
            game.FinishedAt = DateTime.UtcNow;
            await db.SaveChangesAsync();
        }
        return await Broadcast(room);
    }

    public async Task LeaveMatch()
    {
        if (CurrentRoom() is not { } room || PlayerId() is not { } playerId) return;
        bool close;
        lock (room) close = room.Leave(playerId);
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, room.Code);
        Context.Items.Remove(RoomKey);
        if (close)
        {
            rooms.Remove(room.Code);
            await Clients.Group(room.Code).SendAsync("closed", "The host left the match.");
        }
        else await Broadcast(room);
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        if (CurrentRoom() is { } room)
        {
            lock (room) room.Disconnect(Context.ConnectionId);
            await Broadcast(room);
        }
        await base.OnDisconnectedAsync(exception);
    }

    // ---- helpers ----

    private async Task<MatchState> Enter(MatchRoom room, int playerId)
    {
        lock (room) room.Connect(Context.ConnectionId, playerId);
        Context.Items[RoomKey] = room;
        Context.Items["player"] = playerId;
        await Groups.AddToGroupAsync(Context.ConnectionId, room.Code);
        return await Broadcast(room);
    }

    private async Task<MatchState> Broadcast(MatchRoom room)
    {
        MatchState state;
        lock (room) state = room.State();
        await Clients.Group(room.Code).SendAsync("state", state);
        return state;
    }

    private async Task<MatchPlayer> FindPlayer(int playerId) =>
        await db.Players.FindAsync(playerId) is { } p ? new MatchPlayer(p.Id, p.Name) : throw new HubException("Player does not exist.");

    private (MatchRoom Room, int PlayerId) Require() =>
        CurrentRoom() is { } room && PlayerId() is { } playerId
            ? (room, playerId)
            : throw new HubException("Join a match first.");

    private MatchRoom? CurrentRoom() => Context.Items.TryGetValue(RoomKey, out var r) ? r as MatchRoom : null;
    private int? PlayerId() => Context.Items.TryGetValue("player", out var p) ? p as int? : null;

    /// <summary>Turns a room rule violation into a message the player sees.</summary>
    private static T Run<T>(Func<T> action)
    {
        try { return action(); } catch (MatchException e) { throw new HubException(e.Message); }
    }

    private static void Run(Action action) => Run(() => { action(); return 0; });
}
