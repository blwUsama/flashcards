import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Card, CardInput } from './card';
import { TagMatch } from '../tags/tag';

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

  /**
   * All cards in stored order; optionally only one category (including its subcategories) and/or only cards
   * under these tags (each including the tags below it), needing all of them or any.
   */
  list(categoryId: number | null = null, tags: string[] = [], match: TagMatch = 'all') {
    return this.http.get<Card[]>(this.url, { params: filterParams(categoryId, tags, match) });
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

/** ?categoryId=…&tag=a&tag=b&match=any — only the parts that are set. */
export function filterParams(categoryId: number | null, tags: string[], match: TagMatch) {
  let params = new HttpParams();
  if (categoryId !== null) params = params.set('categoryId', categoryId);
  for (const tag of tags) params = params.append('tag', tag);
  if (tags.length && match === 'any') params = params.set('match', 'any');
  return params.keys().length ? params : undefined;
}
