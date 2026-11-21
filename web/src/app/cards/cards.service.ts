import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Card, CardInput } from './card';

@Injectable({ providedIn: 'root' })
export class CardsService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/cards';

  list() {
    return this.http.get<Card[]>(this.url);
  }

  create(input: CardInput) {
    return this.http.post<Card>(this.url, input);
  }

  update(id: number, input: CardInput) {
    return this.http.put<Card>(`${this.url}/${id}`, input);
  }

  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}
