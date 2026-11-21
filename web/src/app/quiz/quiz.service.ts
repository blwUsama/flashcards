import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Card } from '../cards/card';

export type Rating = 'forgot' | 'hard' | 'good' | 'easy';

@Injectable({ providedIn: 'root' })
export class QuizService {
  private readonly http = inject(HttpClient);

  /** Cards due for review, most overdue first; optionally only one category. */
  due(categoryId: number | null = null) {
    const params = categoryId === null ? undefined : new HttpParams().set('categoryId', categoryId);
    return this.http.get<Card[]>('/api/quiz/due', { params });
  }

  /** Records how well a card was remembered; returns the card with its new schedule. */
  review(cardId: number, rating: Rating) {
    return this.http.post<Card>(`/api/cards/${cardId}/review`, { rating });
  }
}
