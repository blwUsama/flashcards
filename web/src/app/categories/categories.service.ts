import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Category } from './category';

@Injectable({ providedIn: 'root' })
export class CategoriesService {
  private readonly http = inject(HttpClient);

  /** All categories A–Z, with card and due counts. */
  list() {
    return this.http.get<Category[]>('/api/categories');
  }
}
