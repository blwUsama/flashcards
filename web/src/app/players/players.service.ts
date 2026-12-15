import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Player } from './player';

export type AttemptMode = 'study' | 'practice';

@Injectable({ providedIn: 'root' })
export class PlayersService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<Player[]>('/api/players');
  }

  create(name: string) {
    return this.http.post<Player>('/api/players', { name });
  }

  remove(id: number) {
    return this.http.delete<void>(`/api/players/${id}`);
  }

  /** Records one answer for stats. */
  recordAttempt(attempt: {
    playerId: number;
    cardId: number;
    correct: boolean;
    mode: AttemptMode;
    gameId?: number | null;
    /** A glossary definition was opened before answering. */
    hinted?: boolean;
  }) {
    return this.http.post('/api/attempts', attempt);
  }
}
