import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Card } from './card';
import { makeCard } from './testing';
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
      makeCard({ id: 2, question: 'Q2', answer: 'A2' }),
      makeCard({ id: 1, question: 'Q1', answer: 'A1' }),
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
    expect(req.request.body).toEqual({
      question: 'New Q',
      answer: 'New A',
      imagePath: null,
      categoryId: null,
      tags: [],
      infoUrl: null,
      notes: [],
      moreImagePaths: [],
    });
    req.flush(makeCard({ id: 1, question: 'New Q', answer: 'New A' }));
    await fixture.whenStable();

    expect(el.querySelectorAll('li').length).toBe(1);
    expect(el.querySelector('li')!.textContent).toContain('New Q');
    expect(question.value).toBe('');
  });

  function buttonByText(el: HTMLElement, label: string) {
    return [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!;
  }

  it('edits a card inline', async () => {
    const fixture = TestBed.createComponent(CardList);
    http.expectOne('/api/cards').flush([makeCard({ id: 1, question: 'Old Q', answer: 'Old A' })]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    buttonByText(el, 'Edit').click();
    await fixture.whenStable();
    const answer = el.querySelector('input[name="editAnswer"]') as HTMLInputElement;
    expect(answer.value).toBe('Old A');
    answer.value = 'New A';
    answer.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    buttonByText(el, 'Save').click();
    const req = http.expectOne({ method: 'PUT', url: '/api/cards/1' });
    expect(req.request.body).toEqual({
      question: 'Old Q',
      answer: 'New A',
      imagePath: null,
      categoryId: null,
      tags: [],
      infoUrl: null,
      notes: [],
      moreImagePaths: [],
    });
    req.flush(makeCard({ id: 1, question: 'Old Q', answer: 'New A' }));
    await fixture.whenStable();

    expect(el.querySelector('li')!.textContent).toContain('New A');
    expect(el.querySelector('input[name="editAnswer"]')).toBeNull();
  });

  it('deletes a card after confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = TestBed.createComponent(CardList);
    http
      .expectOne('/api/cards')
      .flush([
        makeCard({ id: 1, question: 'Q1', answer: 'A1' }),
        makeCard({ id: 2, question: 'Q2', answer: 'A2' }),
      ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    buttonByText(el, 'Delete').click();
    http.expectOne({ method: 'DELETE', url: '/api/cards/1' }).flush(null);
    await fixture.whenStable();

    expect(el.querySelectorAll('li').length).toBe(1);
    expect(el.querySelector('li')!.textContent).toContain('Q2');
  });

  it('keeps the image when editing a card that has one', async () => {
    const fixture = TestBed.createComponent(CardList);
    http
      .expectOne('/api/cards')
      .flush([makeCard({ id: 1, question: '', imagePath: '/api/images/a.png' })]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    buttonByText(el, 'Edit').click();
    await fixture.whenStable();
    buttonByText(el, 'Save').click();
    const req = http.expectOne({ method: 'PUT', url: '/api/cards/1' });
    expect(req.request.body).toEqual({
      question: '',
      answer: 'A1',
      imagePath: '/api/images/a.png',
      categoryId: null,
      tags: [],
      infoUrl: null,
      notes: [],
      moreImagePaths: [],
    });
    req.flush(makeCard({ id: 1, question: '', imagePath: '/api/images/a.png' }));
  });

  it('shows the question image in the list', async () => {
    const el = await render([makeCard({ id: 1, question: '', imagePath: '/api/images/a.png' })]);
    expect(el.querySelector('li img')?.getAttribute('src')).toBe('/api/images/a.png');
  });

  it('saves the chosen category and shows it on the card', async () => {
    const fixture = TestBed.createComponent(CardList);
    http.expectOne('/api/cards').flush([]);
    http
      .expectOne('/api/categories')
      .flush([{ id: 7, name: 'Birds', parentId: null, cardCount: 0, dueCount: 0 }]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const select = el.querySelector('select[name="categoryId"]') as HTMLSelectElement;
    const option = [...select.options].find((o) => o.textContent!.trim() === 'Birds')!;
    select.value = option.value;
    select.dispatchEvent(new Event('change'));
    const answer = el.querySelector('input[name="answer"]') as HTMLInputElement;
    const question = el.querySelector('textarea')!;
    question.value = 'Q';
    question.dispatchEvent(new Event('input'));
    answer.value = 'A';
    answer.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: '/api/cards' });
    expect(req.request.body.categoryId).toBe(7);
    req.flush(makeCard({ id: 1, question: 'Q', answer: 'A', categoryId: 7 }));
    await fixture.whenStable();

    expect(el.querySelector('li')!.textContent).toContain('Birds');
  });

  it('filters by category (with subcategories), uncategorized, or all', async () => {
    const fixture = TestBed.createComponent(CardList);
    http
      .expectOne('/api/cards')
      .flush([
        makeCard({ id: 1, question: 'Newton', categoryId: 1 }),
        makeCard({ id: 2, question: 'Curie', categoryId: 2 }),
        makeCard({ id: 3, question: 'Robin', categoryId: 3 }),
        makeCard({ id: 4, question: 'Loose', categoryId: null }),
      ]);
    http.expectOne('/api/categories').flush([
      { id: 1, name: 'People in history', parentId: null, cardCount: 2, dueCount: 0 },
      { id: 2, name: 'Women in history', parentId: 1, cardCount: 1, dueCount: 0 },
      { id: 3, name: 'Birds', parentId: null, cardCount: 1, dueCount: 0 },
    ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const select = el.querySelector('#cardFilter') as HTMLSelectElement;
    const shown = () =>
      [...el.querySelectorAll('li p.font-medium')].map((p) => p.textContent!.trim()).sort();
    const choose = async (label: string) => {
      select.value = [...select.options].find((o) => o.textContent!.trim() === label)!.value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    expect(shown()).toEqual(['Curie', 'Loose', 'Newton', 'Robin']);
    await choose('People in history');
    expect(shown()).toEqual(['Curie', 'Newton']); // includes the Women in history subcategory
    expect(el.querySelector('#cardCount')!.textContent).toContain('Showing 2 of 4 cards');
    await choose('Uncategorized');
    expect(shown()).toEqual(['Loose']);
    await choose('All categories');
    expect(shown().length).toBe(4);
  });

  it('sorts the list and reshuffles the stored order', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const fixture = TestBed.createComponent(CardList);
    const stored = [
      makeCard({ id: 2, question: 'Q2', answer: 'Beta' }),
      makeCard({ id: 3, question: 'Q3', answer: 'Alpha' }),
      makeCard({ id: 1, question: 'Q1', answer: 'Gamma' }),
    ];
    http.expectOne('/api/cards').flush(stored);
    http.expectOne('/api/categories').flush([]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const order = () =>
      [...el.querySelectorAll('li p.font-medium')].map((p) => p.textContent!.trim());
    const sortBy = async (value: string) => {
      const select = el.querySelector('#cardSort') as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };

    expect(order()).toEqual(['Q2', 'Q3', 'Q1']); // stored order as the API returns it
    await sortBy('newest');
    expect(order()).toEqual(['Q3', 'Q2', 'Q1']);
    await sortBy('az');
    expect(order()).toEqual(['Q3', 'Q2', 'Q1']); // Alpha, Beta, Gamma

    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Reshuffle')!.click();
    http.expectOne({ method: 'POST', url: '/api/cards/reshuffle' }).flush({ reshuffled: 3 });
    http.expectOne('/api/cards').flush([stored[2], stored[0], stored[1]]);
    await fixture.whenStable();
    expect(order()).toEqual(['Q1', 'Q2', 'Q3']); // new stored order, sort back to "stored"
  });

  it('saves tags typed on a new card and shows them as chips', async () => {
    const fixture = TestBed.createComponent(CardList);
    http.expectOne('/api/cards').flush([]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    const tagBox = el.querySelector('form app-tag-input input') as HTMLInputElement;
    tagBox.value = 'Flags, Europe,';
    tagBox.dispatchEvent(new Event('input'));
    const question = el.querySelector('textarea')!;
    question.value = 'Q';
    question.dispatchEvent(new Event('input'));
    const answer = el.querySelector('input[name="answer"]') as HTMLInputElement;
    answer.value = 'A';
    answer.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne({ method: 'POST', url: '/api/cards' });
    expect(req.request.body.tags).toEqual(['Flags', 'Europe']);
    req.flush(makeCard({ id: 1, question: 'Q', answer: 'A', tags: ['Flags', 'Europe'] }));
    await fixture.whenStable();
    expect(el.querySelector('li')!.textContent).toContain('Europe');
  });

  it('filters by tags through grandparents, with all / any, or untagged only', async () => {
    const fixture = TestBed.createComponent(CardList);
    http
      .expectOne('/api/cards')
      .flush([
        makeCard({ id: 1, question: 'Logan', tags: ['Dacia'] }),
        makeCard({ id: 2, question: 'Focus', tags: ['Cars'] }),
        makeCard({ id: 3, question: 'Brake pad', tags: ['Parts'] }),
        makeCard({ id: 4, question: 'Loose' }),
      ]);
    const tag = (id: number, name: string, parentIds: number[] = []) => ({
      id,
      name,
      parentIds,
      cardCount: 0,
      dueCount: 0,
    });
    http
      .expectOne('/api/tags')
      .flush([
        tag(1, 'Vehicles'),
        tag(2, 'Cars', [1]),
        tag(3, 'Dacia', [2, 4]),
        tag(4, 'Made in Romania'),
        tag(5, 'Parts', [4]),
      ]);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const shown = () =>
      [...el.querySelectorAll('li p.font-medium')].map((p) => p.textContent!.trim()).sort();
    const box = () => el.querySelector('#filterTags input') as HTMLInputElement;
    const addFilter = async (text: string) => {
      box().value = text + ',';
      box().dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };

    await addFilter('Vehicles');
    expect(shown()).toEqual(['Focus', 'Logan']); // Dacia is under Cars, under Vehicles
    await addFilter('Made in Romania');
    expect(shown()).toEqual(['Logan']); // all: a Vehicle AND made in Romania
    const match = el.querySelector('#filterMatch') as HTMLSelectElement;
    match.value = 'any';
    match.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(shown()).toEqual(['Brake pad', 'Focus', 'Logan']);

    const untagged = el.querySelector('input[name="untaggedOnly"]') as HTMLInputElement;
    untagged.click();
    await fixture.whenStable();
    expect(shown()).toEqual(['Loose']);
  });
});
