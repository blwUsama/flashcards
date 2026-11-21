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

  it('adds a card from the form', async () => {
    const fixture = TestBed.createComponent(CardList);
    http.expectOne('/api/cards').flush([]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const question = el.querySelector('textarea')!;
    const answer = el.querySelector('input[name="answer"]') as HTMLInputElement;
    question.value = 'New Q';
    question.dispatchEvent(new Event('input'));
    answer.value = 'New A';
    answer.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: '/api/cards' });
    expect(req.request.body).toEqual({ question: 'New Q', answer: 'New A' });
    req.flush({ id: 1, question: 'New Q', answer: 'New A', createdAt: '' });
    await fixture.whenStable();

    expect(el.querySelectorAll('li').length).toBe(1);
    expect(el.querySelector('li')!.textContent).toContain('New Q');
    expect(question.value).toBe('');
  });
});
