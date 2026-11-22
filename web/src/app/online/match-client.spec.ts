import { TestBed } from '@angular/core/testing';
import { HubConnection, HubConnectionState } from '@microsoft/signalr';
import { MATCH_CONNECTION, MatchClient, MatchState } from './match-client';

/** Minimal stand-in for a SignalR connection. */
class FakeConnection {
  state = HubConnectionState.Disconnected;
  handlers: Record<string, (arg: unknown) => void> = {};
  invoke = vi.fn();
  on(name: string, fn: (arg: unknown) => void) {
    this.handlers[name] = fn;
  }
  async start() {
    this.state = HubConnectionState.Connected;
  }
}

const lobby = (code = 'ABCDEF'): MatchState => ({
  code,
  status: 'lobby',
  tags: [],
  matchAny: false,
  size: null,
  hostId: 1,
  players: [{ id: 1, name: 'Petru', score: 0, connected: true }],
  index: 0,
  total: 0,
  turnPlayerId: null,
  card: null,
  reveal: null,
  winnerId: null,
  chat: [],
});

describe('MatchClient', () => {
  let fake: FakeConnection;
  let client: MatchClient;

  beforeEach(() => {
    fake = new FakeConnection();
    TestBed.configureTestingModule({
      providers: [{ provide: MATCH_CONNECTION, useValue: () => fake as unknown as HubConnection }],
    });
    client = TestBed.inject(MatchClient);
  });

  it('connects on first use and keeps the returned state', async () => {
    fake.invoke.mockResolvedValue(lobby());
    await client.create(1, 10, ['Flags', 'Europe'], 'any');
    expect(fake.state).toBe(HubConnectionState.Connected);
    expect(fake.invoke).toHaveBeenCalledWith('CreateMatch', 1, 10, ['Flags', 'Europe'], true);
    expect(client.state()?.code).toBe('ABCDEF');
  });

  it('sends chat messages to the room', async () => {
    const said = {
      ...lobby(),
      chat: [{ id: 1, playerId: 1, name: 'Petru', text: 'hi', sentAt: '2026-11-22T15:00:00Z' }],
    };
    fake.invoke.mockResolvedValue(said);
    expect(await client.say('hi')).toEqual(said);
    expect(fake.invoke).toHaveBeenCalledWith('SendChat', 'hi');
    expect(client.state()?.chat[0].text).toBe('hi');
  });

  it('updates state when the server pushes it', async () => {
    fake.invoke.mockResolvedValue(lobby());
    await client.join(' abcdef ', 2);
    expect(fake.invoke).toHaveBeenCalledWith('JoinMatch', 'ABCDEF', 2);
    fake.handlers['state']({ ...lobby(), status: 'playing' });
    expect(client.state()?.status).toBe('playing');
  });

  it('shows the server rule message on errors', async () => {
    fake.invoke.mockRejectedValue(
      new Error(
        "An unexpected error occurred invoking 'JoinMatch' on the server. HubException: This match is full.",
      ),
    );
    await client.join('ABCDEF', 3);
    expect(client.error()).toBe('This match is full.');
  });

  it('clears the match when the host closes it', async () => {
    fake.invoke.mockResolvedValue(lobby());
    await client.join('ABCDEF', 2);
    fake.handlers['closed']('The host left the match.');
    expect(client.state()).toBeNull();
    expect(client.closed()).toBe('The host left the match.');
  });
});
