import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Card } from '../cards/card';
import { makeCard } from '../cards/testing';
import { Player } from '../players/player';
import { Quiz, SESSION_SIZE } from './quiz';
import { GlossaryTerm } from '../glossary/glossary';

describe('Quiz', () => {
  let http: HttpTestingController;

  const makeCards = (n: number): Card[] =>
    Array.from({ length: n }, (_, i) => makeCard({ id: i + 1 }));

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [Quiz],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'quiz', component: Quiz }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Every quiz loads the tag list for its picker; tests that don't care just answer it.
    http.match('/api/tags').forEach((r) => r.flush([]));
    http.match('/api/glossary').forEach((r) => r.flush([]));
    http.verify();
    localStorage.clear();
  });

  async function render(due: Card[], players: Player[] = []) {
    const fixture = TestBed.createComponent(Quiz);
    http.expectOne('/api/players').flush(players);
    await fixture.whenStable();
    http.expectOne('/api/quiz/due').flush(due);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const click = async (label: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
      await fixture.whenStable();
    };
    const currentCard = () => {
      const q = el.querySelector('.text-2xl')!.textContent!.trim();
      return due.find((c) => c.question === q)!;
    };
    return { fixture, el, click, currentCard };
  }

  it('shows "All caught up" when nothing is due', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('All caught up!');
  });

  it('hides the answer until "Show answer" is clicked', async () => {
    const { el, click } = await render(makeCards(1));
    expect(el.textContent).toContain('Q1');
    expect(el.textContent).not.toContain('A1');

    await click('Give up');
    expect(el.textContent).toContain('A1');
    for (const label of ['Forgot', 'Hard', 'Good', 'Easy']) expect(el.textContent).toContain(label);
  });

  it('sends the rating for each card, then shows the done screen', async () => {
    const { fixture, el, click, currentCard } = await render(makeCards(2));

    for (const rating of ['good', 'forgot'] as const) {
      const card = currentCard();
      await click('Give up');
      await click(rating === 'good' ? 'Good' : 'Forgot');
      const req = http.expectOne({ method: 'POST', url: `/api/cards/${card.id}/review` });
      expect(req.request.body).toEqual({ rating });
      req.flush(card);
      await fixture.whenStable();
    }

    expect(el.textContent).toContain('Done!');
    expect(el.textContent).toContain('You got 0 of 2 right.');

    await click('Study again');
    http.expectOne('/api/quiz/due').flush([]);
    await fixture.whenStable();
    expect(el.textContent).toContain('All caught up!');
  });

  it('stays on the card if saving the rating fails', async () => {
    const { fixture, el, click } = await render(makeCards(1));
    await click('Give up');
    await click('Good');
    http
      .expectOne('/api/cards/1/review')
      .flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();
    expect(el.textContent).toContain('Could not save your answer.');
    expect(el.textContent).toContain('Q1');
  });

  it(`limits a session to ${SESSION_SIZE} cards`, async () => {
    const { el } = await render(makeCards(SESSION_SIZE + 5));
    expect(el.textContent).toContain(`Card 1 of ${SESSION_SIZE}`);
  });

  it('shows the question image for image cards', async () => {
    const { el, click } = await render([
      makeCard({ id: 1, question: '', imagePath: '/api/images/bird.png' }),
    ]);
    expect(el.querySelector('img')?.getAttribute('src')).toBe('/api/images/bird.png');
    expect(el.textContent).not.toContain('A1');
    await click('Give up');
    expect(el.textContent).toContain('A1');
  });

  it('practice mode: every card under the tag (no limit), Next instead of rating', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?tag=People&mode=practice', Quiz);
    http.expectOne('/api/players').flush([]);
    http
      .expectOne((req) => req.url === '/api/cards' && req.params.get('tag') === 'People')
      .flush(makeCards(SESSION_SIZE + 2));
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    const click = async (label: string) => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === label)!.click();
      await harness.fixture.whenStable();
    };

    expect(el.textContent).toContain('Practice');
    expect(el.textContent).toContain(`Card 1 of ${SESSION_SIZE + 2}`);
    await click('Give up');
    expect(el.textContent).not.toContain('How well did you remember it?');
    await click('Next'); // no review request: http.verify() in afterEach would fail otherwise
    expect(el.textContent).toContain(`Card 2 of ${SESSION_SIZE + 2}`);
  });

  it('offers practice when nothing is due', async () => {
    const { el } = await render([]);
    expect(el.textContent).toContain('Practice all cards anyway');
  });

  it('"Retake these cards" replays the same cards without rating them', async () => {
    const { fixture, el, click, currentCard } = await render(makeCards(2));
    for (let i = 0; i < 2; i++) {
      const card = currentCard();
      await click('Give up');
      await click('Good');
      http.expectOne(`/api/cards/${card.id}/review`).flush(card);
      await fixture.whenStable();
    }
    expect(el.textContent).toContain('Done!');

    await click('Retake these cards');
    expect(el.textContent).toContain('Card 1 of 2');
    await click('Give up');
    await click('Next'); // unrated: no request (verified in afterEach)
    await click('Give up');
    await click('Next');
    expect(el.textContent).toContain('You got 0 of 2 right.');
  });

  async function typeAnswer(
    el: HTMLElement,
    fixture: { whenStable(): Promise<unknown> },
    text: string,
  ) {
    const input = el.querySelector('input[name="guess"]') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    // Answer the server check the way the API would for makeCard's answers ("A<id>").
    const req = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/check'));
    const id = req.request.url.split('/').at(-2);
    const correct = text.trim().toLowerCase() === `a${id}`;
    req.flush({ correct, kind: correct ? 'exact' : 'wrong', answer: `A${id}` });
    await fixture.whenStable();
  }

  describe('glossary terms', () => {
    const hostPool: GlossaryTerm = {
      id: 1,
      term: 'Host pool',
      aliases: ['host pools'],
      definition: 'A group of identical session host VMs.',
      infoUrl: 'https://learn.microsoft.com/azure/virtual-desktop/terminology',
    };

    async function renderWithTerms() {
      localStorage.setItem('flashcards.playerIds', JSON.stringify([7]));
      const card = makeCard({ id: 1, question: 'How many host pools can one workspace show?' });
      const rendered = await render([card], [{ id: 7, name: 'Petru', createdAt: '' }]);
      http.expectOne('/api/glossary').flush([hostPool]);
      http.expectOne('/api/games').flush({ id: 3 });
      await rendered.fixture.whenStable();
      return rendered;
    }

    it('underlines a term in the question; opening it before answering is a hint', async () => {
      const { fixture, el } = await renderWithTerms();
      const term = el.querySelector<HTMLButtonElement>('#question button.term')!;
      expect(term.textContent).toBe('host pools');
      expect(el.querySelector('#question')!.textContent).toBe(
        'How many host pools can one workspace show?',
      );
      expect(el.querySelector('#definition')).toBeNull();

      term.click();
      await fixture.whenStable();
      expect(el.querySelector('#definition')!.textContent).toContain(hostPool.definition);
      expect(el.querySelector('#definition a')!.getAttribute('href')).toBe(hostPool.infoUrl);
      expect(el.querySelector('#hintUsed')).not.toBeNull();

      // Right with a hint: Hard is suggested, and the attempt is marked.
      await typeAnswer(el, fixture, 'A1');
      const hard = [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Hard')!;
      expect(hard.classList).toContain('ring-4');
      hard.click();
      http.expectOne('/api/cards/1/review').flush(makeCard({ id: 1 }));
      expect(http.expectOne('/api/attempts').request.body).toMatchObject({
        correct: true,
        hinted: true,
      });
      http.expectOne('/api/games/3/finish').flush({}); // that was the last card
    });

    it('opening a term after answering is not a hint', async () => {
      const { fixture, el } = await renderWithTerms();
      await typeAnswer(el, fixture, 'A1');
      el.querySelector<HTMLButtonElement>('#question button.term')!.click();
      await fixture.whenStable();
      expect(el.querySelector('#definition')).not.toBeNull();
      expect(el.querySelector('#hintUsed')).toBeNull();
      const good = [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Good')!;
      expect(good.classList).toContain('ring-4');
    });
  });

  it('checks a typed answer: right', async () => {
    const { fixture, el } = await render(makeCards(1));
    await typeAnswer(el, fixture, ' a1 ');
    expect(el.textContent).toContain('✓ Right!');
    expect(el.textContent).toContain('A1');
  });

  it('checks a typed answer: wrong, and can be overridden', async () => {
    const { fixture, el, click } = await render(makeCards(1));
    await typeAnswer(el, fixture, 'something else');
    expect(el.textContent).toContain('✗ Wrong');
    expect(el.textContent).toContain('you answered “something else”');
    await click('I was right, count it');
    expect(el.textContent).toContain('✓ Right!');
  });

  it('counts right answers and shows the score at the end (practice)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([]);
    const cards = makeCards(2);
    http.expectOne('/api/cards').flush(cards);
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    const answerOf = () =>
      cards.find((c) => c.question === el.querySelector('.text-2xl')!.textContent!.trim())!.answer;
    const clickNext = async () => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Next')!.click();
      await harness.fixture.whenStable();
    };

    await typeAnswer(el, harness.fixture, answerOf()); // right
    await clickNext();
    expect(el.textContent).toContain('1 right so far');
    await typeAnswer(el, harness.fixture, 'nope'); // wrong
    await clickNext();
    expect(el.textContent).toContain('You got 1 of 2 right.');
  });

  it('records each answer for the selected player', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([7]));
    const { fixture, el, click } = await render(makeCards(1), [
      { id: 7, name: 'Petru', createdAt: '' },
    ]);
    expect(
      (el.querySelector('select#player') as HTMLSelectElement).selectedOptions[0].textContent,
    ).toContain('Petru');

    const game = http.expectOne({ method: 'POST', url: '/api/games' });
    expect(game.request.body).toEqual({ playerIds: [7], tags: [], match: 'all', mode: 'study' });
    game.flush({ id: 3 });

    await typeAnswer(el, fixture, 'A1');
    await click('Good');
    http.expectOne('/api/cards/1/review').flush(makeCard({ id: 1 }));
    const attempt = http.expectOne({ method: 'POST', url: '/api/attempts' });
    expect(attempt.request.body).toEqual({
      playerId: 7,
      cardId: 1,
      correct: true,
      mode: 'study',
      gameId: 3,
      hinted: false,
    });
    attempt.flush({});
    http.expectOne('/api/games/3/finish').flush({});
    await fixture.whenStable();
  });

  it('2 players: alternating turns, live scores, winner, even number of cards', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([7, 8]));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([
      { id: 7, name: 'Petru', createdAt: '' },
      { id: 8, name: 'Ana', createdAt: '' },
    ]);
    await harness.fixture.whenStable();
    const cards = makeCards(3);
    http.expectOne('/api/cards').flush(cards); // 3 cards → trimmed to 2 (one each)
    const game = http.expectOne({ method: 'POST', url: '/api/games' });
    expect(game.request.body).toEqual({ playerIds: [7, 8], tags: [], match: 'all', mode: 'practice' });
    game.flush({ id: 5 });
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    const answerOf = () =>
      cards.find(
        (c) => c.question === el.querySelector('.text-2xl.font-medium')!.textContent!.trim(),
      )!.answer;
    const clickNext = async () => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Next')!.click();
      await harness.fixture.whenStable();
    };

    expect(el.textContent).toContain('Card 1 of 2');
    expect(el.textContent).toContain("Petru's turn");
    await typeAnswer(el, harness.fixture, answerOf()); // Petru right
    await clickNext();
    expect(http.expectOne('/api/attempts').request.body).toMatchObject({
      playerId: 7,
      correct: true,
      gameId: 5,
    });

    expect(el.textContent).toContain("Ana's turn");
    await typeAnswer(el, harness.fixture, 'no idea'); // Ana wrong
    await clickNext();
    expect(http.expectOne('/api/attempts').request.body).toMatchObject({
      playerId: 8,
      correct: false,
      gameId: 5,
    });
    http.expectOne('/api/games/5/finish').flush({});
    await harness.fixture.whenStable();

    expect(el.textContent).toContain('🏆 Petru wins!');
    expect(el.textContent).toContain('Petru 1 – 0 Ana');
  });

  it('changing player keeps the typed answer and the current card', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([7]));
    const players = [
      { id: 7, name: 'Petru', createdAt: '' },
      { id: 8, name: 'Ana', createdAt: '' },
    ];
    const { fixture, el } = await render(makeCards(3), players);
    http.expectOne('/api/games').flush({ id: 1 });
    const question = el.querySelector('.text-2xl')!.textContent;
    const input = el.querySelector('input[name="guess"]') as HTMLInputElement;
    input.value = 'half typed';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    const select = el.querySelector('select#player') as HTMLSelectElement;
    select.value = [...select.options].find((o) => o.textContent!.includes('Ana'))!.value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const game = http.expectOne('/api/games');
    expect(game.request.body.playerIds).toEqual([8]);
    game.flush({ id: 2 });
    await fixture.whenStable();

    expect((el.querySelector('input[name="guess"]') as HTMLInputElement).value).toBe('half typed');
    expect(el.querySelector('.text-2xl')!.textContent).toBe(question);
  });

  it('studies the tags from ?tag= (all or any) and shows them in the heading', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?tag=Flags&tag=Europe&match=any', Quiz);
    http.expectOne('/api/players').flush([]);
    const req = http.expectOne((r) => r.url === '/api/quiz/due');
    expect(req.request.params.getAll('tag')).toEqual(['Flags', 'Europe']);
    expect(req.request.params.get('match')).toBe('any');
    req.flush(makeCards(2));
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    expect(el.querySelector('h2')!.textContent).toContain('Flags or Europe');
    expect((el.querySelector('select#tagMatch') as HTMLSelectElement).value).toBe('any');
  });

  it('tag picker adds a tag to the URL, keeping the mode, and restarts with those cards', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([]);
    http.expectOne('/api/cards').flush(makeCards(1));
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;

    const box = el.querySelector('#quizTags input') as HTMLInputElement;
    box.value = 'History,';
    box.dispatchEvent(new Event('input'));
    await harness.fixture.whenStable();
    http
      .expectOne((r) => r.url === '/api/cards' && r.params.getAll('tag')?.join() === 'History')
      .flush(makeCards(1));
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/quiz?mode=practice&tag=History');
    expect(el.querySelector('h2')!.textContent).toContain('History');
  });

  it('shows a "More info" link with the answer when the card has one', async () => {
    const { el, click } = await render([makeCard({ id: 1, infoUrl: 'https://example.org/a1' })]);
    expect(el.querySelector('a[href="https://example.org/a1"]')).toBeNull();
    await click('Give up');
    const link = el.querySelector('a[href="https://example.org/a1"]') as HTMLAnchorElement;
    expect(link.textContent).toContain('More info');
    expect(link.target).toBe('_blank');
  });

  it('shows the card notes with the answer', async () => {
    const { el, click } = await render([
      makeCard({ id: 1, notes: ['Mnemonic: A for apple', 'Line 1\nLine 2'] }),
    ]);
    expect(el.textContent).not.toContain('Mnemonic');
    await click('Give up');
    const notes = [...el.querySelectorAll('ul li')].map((li) => li.textContent!.trim());
    expect(notes).toEqual(['Mnemonic: A for apple', 'Line 1\nLine 2']);
  });

  it('arrow keys: → marks right and moves on, ← marks wrong (practice)', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([]);
    http.expectOne('/api/cards').flush(makeCards(2));
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    const press = async (key: string) => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await harness.fixture.whenStable();
    };
    const showAnswer = async () => {
      [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Give up')!.click();
      await harness.fixture.whenStable();
    };

    await press('ArrowRight'); // ignored before the answer is shown
    expect(el.textContent).toContain('Card 1 of 2');
    await showAnswer(); // counts as wrong…
    await press('ArrowRight'); // …but → says "I got it right"
    expect(el.textContent).toContain('Card 2 of 2');
    expect(el.textContent).toContain('1 right so far');
    await showAnswer();
    await press('ArrowLeft');
    expect(el.textContent).toContain('You got 1 of 2 right.');
  });

  it('swipe right in study mode rates the card Good', async () => {
    const { fixture, el } = await render(makeCards(1));
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Give up')!.click();
    await fixture.whenStable();
    const card = el.querySelector('.touch-pan-y') as HTMLElement;
    card.dispatchEvent(new PointerEvent('pointerdown', { clientX: 100, clientY: 100 }));
    card.dispatchEvent(new PointerEvent('pointermove', { clientX: 220, clientY: 105 }));
    card.dispatchEvent(new PointerEvent('pointerup', { clientX: 220, clientY: 105 }));
    const req = http.expectOne('/api/cards/1/review');
    expect(req.request.body).toEqual({ rating: 'good' });
    req.flush(makeCard({ id: 1 }));
    await fixture.whenStable();
  });

  it('2 players also alternate in study mode (each rating goes to the turn player)', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([7, 8]));
    const { fixture, el, click } = await render(makeCards(2), [
      { id: 7, name: 'Petru', createdAt: '' },
      { id: 8, name: 'Ana', createdAt: '' },
    ]);
    const game = http.expectOne('/api/games');
    expect(game.request.body).toEqual({ playerIds: [7, 8], tags: [], match: 'all', mode: 'study' });
    game.flush({ id: 9 });
    await fixture.whenStable();

    for (const [playerId, name] of [
      [7, 'Petru'],
      [8, 'Ana'],
    ] as const) {
      expect(el.textContent).toContain(`${name}'s turn`);
      await click('Give up');
      await click('Forgot');
      http.expectOne((r) => r.url.endsWith('/review')).flush(makeCard({ id: 1 }));
      await fixture.whenStable();
      expect(http.expectOne('/api/attempts').request.body).toMatchObject({
        playerId,
        mode: 'study',
        gameId: 9,
      });
    }
    http.expectOne('/api/games/9/finish').flush({});
    await fixture.whenStable();
    expect(el.textContent).toContain("It's a tie!");
  });

  it('choosing the number of cards starts a session with that many (and is remembered)', async () => {
    const { fixture, el } = await render(makeCards(12));
    expect(el.textContent).toContain(`Card 1 of ${SESSION_SIZE}`); // default in study mode
    const select = el.querySelector('select#sessionSize') as HTMLSelectElement;
    select.value = [...select.options].find((o) => o.textContent!.trim() === '5')!.value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    http.expectOne('/api/quiz/due').flush(makeCards(12));
    await fixture.whenStable();
    expect(el.textContent).toContain('Card 1 of 5');
    expect(localStorage.getItem('flashcards.sessionSize')).toBe('5');

    select.value = [...select.options].find((o) => o.textContent!.trim() === 'All')!.value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    http.expectOne('/api/quiz/due').flush(makeCards(12));
    await fixture.whenStable();
    expect(el.textContent).toContain('Card 1 of 12');
  });

  it('shows why a loose answer was accepted', async () => {
    const { fixture, el } = await render(makeCards(1));
    const input = el.querySelector('input[name="guess"]') as HTMLInputElement;
    input.value = 'a 1';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/cards/1/check');
    expect(req.request.body).toEqual({ guess: 'a 1' });
    req.flush({ correct: true, kind: 'typo', answer: 'A1' });
    await fixture.whenStable();
    expect(el.textContent).toContain('✓ Right!');
    expect(el.textContent).toContain('(small typo)');
  });

  it('keyboard: ↓ shows the answer, Enter goes to the next card, ↑ focuses the box', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([]);
    http.expectOne('/api/cards').flush(makeCards(2));
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;
    const input = () => el.querySelector('input[name="guess"]') as HTMLInputElement;
    const press = async (key: string, target: EventTarget = document) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await harness.fixture.whenStable();
    };

    await press('ArrowDown', input()); // ↓ inside the answer box = show answer
    expect(el.textContent).toContain('✗ Wrong');
    await press('Enter'); // next, keeping the verdict
    expect(el.textContent).toContain('Card 2 of 2');
    expect(el.textContent).toContain('0 right so far');

    input().blur();
    await press('ArrowUp'); // focus the box again
    expect(document.activeElement).toBe(input());
  });

  it('simulation plays the session by itself, saves nothing, and summarizes per main tag', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([7]));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/quiz?mode=practice', Quiz);
    http.expectOne('/api/players').flush([{ id: 7, name: 'Petru', createdAt: '' }]);
    http
      .expectOne('/api/cards')
      .flush([
        makeCard({ id: 1, tags: ['Flags', 'Europe'] }),
        makeCard({ id: 2, tags: ['Flags'] }),
        makeCard({ id: 3, tags: ['FSLogix'] }),
        makeCard({ id: 4, tags: ['FSLogix'] }),
      ]);
    http.expectOne('/api/games').flush({ id: 9 });
    await harness.fixture.whenStable();
    const el = harness.routeNativeElement!;

    vi.useFakeTimers();
    [...el.querySelectorAll('button')].find((b) => b.textContent!.includes('Run'))!.click();
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(400);
      harness.detectChanges();
    }
    vi.useRealTimers();
    await harness.fixture.whenStable();

    expect(el.textContent).toContain('You got 4 of 4 right.'); // all knowledge
    const rows = [...el.querySelectorAll('#simSummary li.flex')].map((li) =>
      [...li.querySelectorAll('span')].map((span) => span.textContent!.trim()).join(' '),
    );
    expect(rows).toEqual(['Flags 2', 'FSLogix 2']);
    // afterEach's http.verify() proves no attempt, review or game-finish request was sent.
  });
});
