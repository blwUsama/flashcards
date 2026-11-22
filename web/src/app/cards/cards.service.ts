import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Card, CardInput } from './card';

export type MatchKind = 'exact' | 'alternative' | 'wordOrder' | 'typo' | 'wrong';

export interface CheckResult {
  correct: boolean;
  kind: MatchKind;
  answer: string;
}

@Injectable({ providedIn: 'root' })
export class CardsService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/cards';

  /** All cards, newest first; optionally only one category (including its subcategories). */
  list(categoryId: number | null = null) {
    const params = categoryId === null ? undefined : new HttpParams().set('categoryId', categoryId);
    return this.http.get<Card[]>(this.url, { params });
  }

  create(input: CardInput) {
    return this.http.post<Card>(this.url, input);
  }

  /** Gives every card a new random stored position (the default "Stored order"). */
  reshuffle() {
    return this.http.post<{ reshuffled: number }>(`${this.url}/reshuffle`, {});
  }

  /** Judges a typed guess on the server (shared matcher for every quiz mode). */
  check(id: number, guess: string) {
    return this.http.post<CheckResult>(`${this.url}/${id}/check`, { guess });
  }

  update(id: number, input: CardInput) {
    return this.http.put<Card>(`${this.url}/${id}`, input);
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
