import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Card } from '../cards/card';
import { tagParams } from '../cards/cards.service';
import { TagMatch } from '../tags/tag';

export type Rating = 'forgot' | 'hard' | 'good' | 'easy';

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly http = inject(HttpClient);

  /** Cards due for review, most overdue first; optionally only these tags (each including the tags below it). */
  due(tags: string[] = [], match: TagMatch = 'all') {
    return this.http.get<Card[]>('/api/quiz/due', { params: tagParams(tags, match) });
  }

  /** Records how well a card was remembered; returns the card with its new schedule. */
  review(cardId: number, rating: Rating) {
    return this.http.post<Card>(`/api/cards/${cardId}/review`, { rating });
  }
}
