import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Card } from '../cards/card';
import { Quiz, SESSION_SIZE } from './quiz';

describe('Quiz', () => {
  let http: HttpTestingController;

  const makeCards = (n: number): Card[] =>
    Array.from({ length: n }, (_, i) => ({
      id: i + 1,
      question: `Q${i + 1}`,
      answer: `A${i + 1}`,
      createdAt: '',
    }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Quiz],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(cards: Card[]) {
    const fixture = TestBed.createComponent(Quiz);
    http.expectOne('/api/cards').flush(cards);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (label: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
      await fixture.whenStable();
    };
    return { el, click };
  }

  it('shows an empty state when there are no cards', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('No cards yet.');
  });

  it('hides the answer until "Show answer" is clicked', async () => {
    const { el, click } = await render(makeCards(1));
    expect(el.textContent).toContain('Q1');
    expect(el.textContent).not.toContain('A1');

    await click('Show answer');
    expect(el.textContent).toContain('A1');
  });

  it('goes through every card once, then shows the done screen', async () => {
    const { el, click } = await render(makeCards(3));
    const seen = new Set<string>();

    for (let i = 1; i <= 3; i++) {
      expect(el.textContent).toContain(`Card ${i} of 3`);
      seen.add(el.querySelector('.text-2xl')!.textContent!.trim());
      await click('Show answer');
      await click('Next');
    }

    expect(seen).toEqual(new Set(['Q1', 'Q2', 'Q3']));
    expect(el.textContent).toContain('Done!');
    expect(el.textContent).toContain('You went through 3 cards.');

    await click('Study again');
    expect(el.textContent).toContain('Card 1 of 3');
  });

  it(`limits a session to ${SESSION_SIZE} cards`, async () => {
    const { el } = await render(makeCards(SESSION_SIZE + 5));
    expect(el.textContent).toContain(`Card 1 of ${SESSION_SIZE}`);
  });
});
