using Microsoft.AspNetCore.SignalR;

namespace Flashcards.Api.Matches;

/// <summary>
/// Real-time endpoint for online matches (/hubs/match). Clients call methods on it and receive
/// the match state pushed to every player in the room.
/// </summary>
public class MatchHub : Hub
{
    /// <summary>Connectivity check: returns "pong".</summary>
    public string Ping() => "pong";
}
