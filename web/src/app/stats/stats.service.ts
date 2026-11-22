import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';

export interface PlayerStats {
  playerId: number;
  name: string;
  answered: number;
  correct: number;
  accuracy: number;
  bestStreak: number;
  currentStreak: number;
  lastPlayed: string | null;
  last7Days: { date: string; answered: number; correct: number }[];
  /** Per tag on the answered cards (a card with several tags counts for each); name null = untagged. */
  byTag: { name: string | null; answered: number; correct: number }[];
  hardestCards: {
    cardId: number;
    answer: string;
    imagePath: string | null;
    answered: number;
    correct: number;
  }[];
  games: { played: number; won: number; lost: number; tied: number };
}

export interface HeadToHead {
  playerA: number;
  playerB: number;
  games: number;
  aWins: number;
  bWins: number;
  ties: number;
}

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);

  player(id: number) {
    return this.http.get<PlayerStats>(`/api/players/${id}/stats`);
  }

  headToHead(a: number, b: number) {
    return this.http.get<HeadToHead>('/api/players/head-to-head', {
      params: new HttpParams().set('a', a).set('b', b),
    });
  }
}
