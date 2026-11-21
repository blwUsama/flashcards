import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { RouterOutlet } from '@angular/router';
import { catchError, of } from 'rxjs';

@Component({
  imports: [RouterOutlet],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly http = inject(HttpClient);

  // Temporary: proves the web app can reach the API. Remove once real endpoints exist.
  protected readonly apiStatus = toSignal(
    this.http
      .get('/api/health', { responseType: 'text' })
      .pipe(catchError(() => of('unreachable'))),
    { initialValue: 'checking…' },
  );
}
