import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Card } from '../cards/card';
import { filterParams } from '../cards/cards.service';
import { TagMatch } from '../tags/tag';

export type Rating = 'forgot' | 'hard' | 'good' | 'easy';

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly http = inject(HttpClient);

  /** Cards due for review, most overdue first; optionally only one category and/or these tags. */
  due(categoryId: number | null = null, tags: string[] = [], match: TagMatch = 'all') {
    return this.http.get<Card[]>('/api/quiz/due', { params: filterParams(categoryId, tags, match) });
  }

  /** Records how well a card was remembered; returns the card with its new schedule. */
  review(cardId: number, rating: Rating) {
    return this.http.post<Card>(`/api/cards/${cardId}/review`, { rating });
  }
}
