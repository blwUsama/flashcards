import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Card } from './card';
import { CardList } from './card-list';

describe('CardList', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CardList],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  async function render(response: Card[]) {
    const fixture = TestBed.createComponent(CardList);
    http.expectOne('/api/cards').flush(response);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the cards from the API', async () => {
    const el = await render([
      { id: 2, question: 'Q2', answer: 'A2', createdAt: '' },
      { id: 1, question: 'Q1', answer: 'A1', createdAt: '' },
    ]);
    const items = el.querySelectorAll('li');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('Q2');
    expect(items[0].textContent).toContain('A2');
  });

  it('shows an empty state when there are no cards', async () => {
    const el = await render([]);
    expect(el.textContent).toContain('No cards yet.');
  });
});
