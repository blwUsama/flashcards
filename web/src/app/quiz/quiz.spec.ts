import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Card } from '../cards/card';
import { Quiz } from './quiz';

describe('Quiz', () => {
  let http: HttpTestingController;

  const cards: Card[] = [
    { id: 1, question: 'Q1', answer: 'A1', createdAt: '' },
    { id: 2, question: 'Q2', answer: 'A2', createdAt: '' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Quiz],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(response: Card[]) {
    const fixture = TestBed.createComponent(Quiz);
    http.expectOne('/api/cards').flush(response);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the question of one of the cards', async () => {
    const el = await render(cards);
    expect(el.textContent).toMatch(/Q1|Q2/);
  });

  it('shows an empty state when there are no cards', async () => {
    const el = await render([]);
    expect(el.textContent).toContain('No cards yet.');
  });

  it('hides the answer until "Show answer" is clicked', async () => {
    const fixture = TestBed.createComponent(Quiz);
    http.expectOne('/api/cards').flush([cards[0]]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Q1');
    expect(el.textContent).not.toContain('A1');

    el.querySelector('button')!.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('A1');
    expect(el.querySelector('button')).toBeNull();
  });
});
