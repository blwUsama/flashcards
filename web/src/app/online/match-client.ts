import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import {
  HubConnection,
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
} from '@microsoft/signalr';
import { TagMatch } from '../tags/tag';

export type MatchStatus = 'lobby' | 'playing' | 'finished';

export interface MatchPlayerState {
  id: number;
  name: string;
  score: number;
  connected: boolean;
}

/** A chat line in the room (the server keeps the last 50). */
export interface ChatMessage {
  id: number;
  playerId: number;
  name: string;
  text: string;
  sentAt: string;
}

export interface MatchState {
  code: string;
  status: MatchStatus;
  tags: string[];
  matchAny: boolean;
  size: number | null;
  hostId: number;
  players: MatchPlayerState[];
  index: number;
  total: number;
  turnPlayerId: number | null;
  card: {
    id: number;
    question: string;
    imagePath: string | null;
    moreImagePaths: string[];
    imageCredit: string | null;
  } | null;
  reveal: {
    playerId: number;
    guessed: string | null;
    correct: boolean;
    kind: string;
    answer: string;
    infoUrl: string | null;
    notes: string[];
  } | null;
  winnerId: number | null;
  chat: ChatMessage[];
}

/** Creates the hub connection; replaced in tests with a fake. */
export const MATCH_CONNECTION = new InjectionToken<() => HubConnection>('MATCH_CONNECTION', {
  providedIn: 'root',
  factory: () => () =>
    new HubConnectionBuilder()
      .withUrl('/hubs/match')
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build(),
});

/**
 * Online match connection: call methods on the server hub and keep the latest room state.
 * The server pushes "state" to everyone in the room after every change.
 */
@Injectable({ providedIn: 'root' })
export class MatchClient {
  private readonly createConnection = inject(MATCH_CONNECTION);
  private connection: HubConnection | null = null;

  readonly state = signal<MatchState | null>(null);
  readonly error = signal<string | null>(null);
  /** Set when the host closed the room. */
  readonly closed = signal<string | null>(null);

  private async connect(): Promise<HubConnection> {
    if (this.connection && this.connection.state === HubConnectionState.Connected)
      return this.connection;
    const connection = this.connection ?? this.createConnection();
    if (!this.connection) {
      connection.on('state', (state: MatchState) => this.state.set(state));
      connection.on('closed', (message: string) => {
        this.closed.set(message);
        this.state.set(null);
      });
      this.connection = connection;
    }
    if (connection.state === HubConnectionState.Disconnected) await connection.start();
    return connection;
  }

  /** Calls a hub method; errors become a readable message in `error`. */
  private async call(method: string, ...args: unknown[]): Promise<MatchState | null> {
    this.error.set(null);
    try {
      const connection = await this.connect();
      const state = await connection.invoke<MatchState>(method, ...args);
      if (state) this.state.set(state);
      return state ?? null;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      // HubException messages arrive as "An unexpected error occurred invoking 'X' on the server. HubException: <msg>"
      this.error.set(
        message.includes('HubException: ')
          ? message.split('HubException: ').pop()!
          : 'Could not reach the server.',
      );
      return null;
    }
  }

  /** Hosts a match; cards can be limited to tags (each including the tags below it). */
  create(playerId: number, size: number | null, tags: string[] = [], match: TagMatch = 'all') {
    this.closed.set(null);
    return this.call('CreateMatch', playerId, size, tags, match === 'any');
  }

  join(code: string, playerId: number) {
    this.closed.set(null);
    return this.call('JoinMatch', code.trim().toUpperCase(), playerId);
  }

  start() {
    return this.call('StartMatch');
  }

  answer(guess: string | null) {
    return this.call('SubmitAnswer', guess);
  }

  next() {
    return this.call('NextCard');
  }

  /** Sends a chat message to the room; resolves to the new state, or null if it was refused. */
  say(text: string) {
    return this.call('SendChat', text);
  }

  async leave() {
    if (this.connection?.state === HubConnectionState.Connected)
      await this.connection.invoke('LeaveMatch').catch(() => {});
    this.state.set(null);
  }
}
