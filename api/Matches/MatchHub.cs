using Flashcards.Api.Data;
using Microsoft.AspNetCore.SignalR;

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

    /// <summary>Creates a room hosted by this player; returns its state (with the code to share).</summary>
    public async Task<MatchState> CreateMatch(int playerId, int? categoryId, int? size)
    {
        var player = await FindPlayer(playerId);
        if (categoryId is { } cid && await db.Categories.FindAsync(cid) is null) throw new HubException("Category does not exist.");
        var room = rooms.Create(player, categoryId, size is > 0 ? size : null);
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

    private MatchRoom? CurrentRoom() => Context.Items.TryGetValue(RoomKey, out var r) ? r as MatchRoom : null;
    private int? PlayerId() => Context.Items.TryGetValue("player", out var p) ? p as int? : null;

    /// <summary>Turns a room rule violation into a message the player sees.</summary>
    private static T Run<T>(Func<T> action)
    {
        try { return action(); } catch (MatchException e) { throw new HubException(e.Message); }
    }

    private static void Run(Action action) => Run(() => { action(); return 0; });
}
