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
   * All cards in stored order; optionally only cards under these tags (each including the tags below it),
   * needing all of them or any.
   */
  list(tags: string[] = [], match: TagMatch = 'all') {
    return this.http.get<Card[]>(this.url, { params: tagParams(tags, match) });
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

/** ?tag=a&tag=b&match=any — nothing when no tags are selected. */
export function tagParams(tags: string[], match: TagMatch) {
  let params = new HttpParams();
  for (const tag of tags) params = params.append('tag', tag);
  if (tags.length && match === 'any') params = params.set('match', 'any');
  return params.keys().length ? params : undefined;
}
