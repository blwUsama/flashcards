import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';

@Injectable({ providedIn: 'root' })
export class ImagesService {
  private readonly http = inject(HttpClient);

  /** Uploads an image; returns its URL path, e.g. "/api/images/abc.png". */
  upload(file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<{ path: string }>('/api/images', form);
  }
}
