import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Tag, TagMatch } from './tag';

@Injectable({ providedIn: 'root' })
export class TagsService {
  private readonly http = inject(HttpClient);
  private readonly url = '/api/tags';

  /** All tags A–Z with their direct parents and card / due counts. */
  list() {
    return this.http.get<Tag[]>(this.url);
  }

  create(name: string, parentIds: number[] = []) {
    return this.http.post<Tag>(this.url, { name, parentIds });
  }

  /** Rename and/or replace the direct parents (omit parentIds to keep them). */
  update(id: number, changes: { name?: string; parentIds?: number[] }) {
    return this.http.put<Tag>(`${this.url}/${id}`, changes);
  }

  /** Deletes the tag; its children are linked to its parents instead. */
  remove(id: number) {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

/** Query params for a tag filter: ?tag=a&tag=b[&match=any]. No tags → no params. */
export function tagParams(tags: string[], match: TagMatch = 'all'): HttpParams | undefined {
  if (!tags.length) return undefined;
  let params = new HttpParams();
  for (const tag of tags) params = params.append('tag', tag);
  return match === 'any' ? params.set('match', 'any') : params;
}
