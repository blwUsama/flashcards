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
    http
      .expectOne('/api/quiz/due')
      .flush(Array.from({ length: dueCount }, (_, i) => makeCard({ id: i + 1 })));
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows how many cards are due and a start button', async () => {
    const el = await render(3);
    expect(el.textContent).toContain('3');
    expect(el.textContent).toContain('cards due for review');
    expect(el.querySelector('a[href="/quiz"]')?.textContent).toContain('Study all');
  });

  it('shows "All caught up" when nothing is due', async () => {
    const el = await render(0);
    expect(el.textContent).toContain('All caught up.');
    expect(el.querySelector('a[href="/quiz"]')).toBeNull();
  });

  it('lists categories that have cards, with a Study link for each', async () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/quiz/due').flush([makeCard({ id: 1 })]);
    http.expectOne('/api/categories').flush([
      { id: 1, name: 'Birds', parentId: null, cardCount: 3, dueCount: 1 },
      { id: 2, name: 'Cars', parentId: null, cardCount: 2, dueCount: 0 },
      { id: 3, name: 'Empty', parentId: null, cardCount: 0, dueCount: 0 },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const rows = [...el.querySelectorAll('li')].map((li) =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toEqual([
      'Birds 1 due · 3 cards Study Practice all',
      'Cars 0 due · 2 cards Nothing due Practice all',
    ]);
    expect(el.querySelector('li a')?.getAttribute('href')).toBe('/quiz?category=1');
    expect([...el.querySelectorAll('li a')].at(-1)?.getAttribute('href')).toBe(
      '/quiz?category=2&mode=practice',
    );
  });

  it('shows subcategories indented under their parent', async () => {
    const fixture = TestBed.createComponent(Home);
    http.expectOne('/api/quiz/due').flush([]);
    http.expectOne('/api/categories').flush([
      { id: 1, name: 'People in history', parentId: null, cardCount: 22, dueCount: 14 },
      { id: 2, name: 'Women in history', parentId: 1, cardCount: 12, dueCount: 12 },
    ]);
    await fixture.whenStable();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('li')];
    expect(rows.map((li) => li.querySelector('p')!.textContent!.trim())).toEqual([
      'People in history',
      'Women in history',
    ]);
    expect(rows[0].textContent).toContain('includes subcategories');
    expect(rows[1].textContent).not.toContain('includes subcategories');
    expect(rows[1].style.marginLeft).toBe('1.5rem');
  });

  it('lists tags as an outline (a tag under each parent) with study and practice links', async () => {
    const fixture = TestBed.createComponent(Home);
    const tag = (id: number, name: string, parentIds: number[], cardCount: number, dueCount = 0) => ({
      id,
      name,
      parentIds,
      cardCount,
      dueCount,
    });
    http
      .expectOne('/api/tags')
      .flush([
        tag(1, 'Vehicles', [], 2, 1),
        tag(2, 'Cars', [1], 2, 1),
        tag(3, 'Dacia', [2, 4], 1, 1),
        tag(4, 'Made in Romania', [], 1, 1),
        tag(5, 'Empty', [], 0),
      ]);
    http.expectOne('/api/quiz/due').flush([makeCard({ id: 1 })]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const names = [...el.querySelectorAll('li p.font-medium')].map((p) => p.textContent!.trim());
    expect(names).toEqual(['Made in Romania', 'Dacia', 'Vehicles', 'Cars', 'Dacia']);
    const practice = el.querySelector('a[href="/quiz?tag=Cars&mode=practice"]');
    expect(practice?.textContent).toContain('Practice all');
    expect(el.querySelector('a[href="/quiz?tag=Made%20in%20Romania"]')?.textContent).toContain('Study');
  });
});
