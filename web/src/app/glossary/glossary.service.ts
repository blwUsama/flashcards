import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { GlossaryInput, GlossaryTerm } from './glossary';

@Injectable({ providedIn: 'root' })
export class GlossaryService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<GlossaryTerm[]>('/api/glossary');
  }

  create(input: GlossaryInput) {
    return this.http.post<GlossaryTerm>('/api/glossary', input);
  }

  update(id: number, input: GlossaryInput) {
    return this.http.put<GlossaryTerm>(`/api/glossary/${id}`, input);
  }

  remove(id: number) {
    return this.http.delete<void>(`/api/glossary/${id}`);
  }
}
