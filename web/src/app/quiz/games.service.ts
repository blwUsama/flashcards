import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AttemptMode } from '../players/players.service';
import { TagMatch } from '../tags/tag';

export interface PlayerScore {
  playerId: number;
  name: string;
  answered: number;
  correct: number;
}

export interface GameResult {
  id: number;
  categoryId: number | null;
  tags: string[];
  matchAny: boolean;
  mode: AttemptMode;
  createdAt: string;
  finishedAt: string | null;
  scores: PlayerScore[];
  winnerId: number | null;
}

@Injectable({ providedIn: 'root' })
export class GamesService {
  private readonly http = inject(HttpClient);

  start(input: {
    playerIds: number[];
    categoryId: number | null;
    tags?: string[];
    match?: TagMatch;
    mode: AttemptMode;
  }) {
    return this.http.post<GameResult>('/api/games', input);
  }

  finish(id: number) {
    return this.http.post<GameResult>(`/api/games/${id}/finish`, {});
  }
}
