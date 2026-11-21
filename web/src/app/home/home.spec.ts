import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { makeCard } from '../cards/testing';
import { Home } from './home';

describe('Home', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(dueCount: number) {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/quiz/due').flush(Array.from({ length: dueCount }, (_, i) => makeCard({ id: i + 1 })));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows how many cards are due and a start button', async () => {
    const el = await render(3);
    expect(el.textContent).toContain('3');
    expect(el.textContent).toContain('cards due for review');
    expect(el.querySelector('a[href="/quiz"]')?.textContent).toContain('Start studying');
  });

  it('shows "All caught up" when nothing is due', async () => {
    const el = await render(0);
    expect(el.textContent).toContain('All caught up.');
    expect(el.querySelector('a[href="/quiz"]')).toBeNull();
  });
});
