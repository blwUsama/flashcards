import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { MatchClient, MatchState } from './match-client';
import { OnlinePage } from './online-page';

function fakeClient() {
  return {
    state: signal<MatchState | null>(null),
    error: signal<string | null>(null),
    closed: signal<string | null>(null),
    create: vi.fn().mockResolvedValue(null),
    join: vi.fn().mockResolvedValue(null),
    start: vi.fn().mockResolvedValue(null),
    answer: vi.fn().mockResolvedValue(null),
    next: vi.fn().mockResolvedValue(null),
    say: vi.fn().mockResolvedValue(null),
    leave: vi.fn().mockResolvedValue(undefined),
  };
}

const lobby = (players: { id: number; name: string; connected: boolean }[]): MatchState => ({
  code: 'KXQWER',
  status: 'lobby',
  tags: [],
  matchAny: false,
  size: 10,
  hostId: 1,
  players: players.map((p) => ({ ...p, score: 0 })),
  index: 0,
  total: 0,
  turnPlayerId: null,
  card: null,
  reveal: null,
  winnerId: null,
  chat: [],
});

describe('OnlinePage lobby', () => {
  let client: ReturnType<typeof fakeClient>;

  async function render() {
    client = fakeClient();
    TestBed.configureTestingModule({
      imports: [OnlinePage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MatchClient, useValue: client },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(OnlinePage);
    http.expectOne('/api/players').flush([
      { id: 1, name: 'Petru', createdAt: '' },
      { id: 2, name: 'Ana', createdAt: '' },
    ]);
    http
      .expectOne('/api/tags')
      .flush([{ id: 1, name: 'Flags', parentIds: [], cardCount: 3, dueCount: 0 }]);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => localStorage.clear());

  it('hosts a match as the chosen player', async () => {
    const { fixture, el } = await render();
    el.querySelectorAll('form')[0].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.create).toHaveBeenCalledWith(1, 10, [], 'all');
  });

  it('hosts a match limited to tags, needing any of them', async () => {
    const { fixture, el } = await render();
    const box = el.querySelector('#hostTags input') as HTMLInputElement;
    box.value = 'flags, Europe,';
    box.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const match = el.querySelector('#hostTagMatch') as HTMLSelectElement;
    match.value = 'any';
    match.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    el.querySelectorAll('form')[0].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.create).toHaveBeenCalledWith(1, 10, ['Flags', 'Europe'], 'any');
  });

  it('joins with a 6-letter code (uppercased)', async () => {
    const { fixture, el } = await render();
    const input = el.querySelector('#joinCode') as HTMLInputElement;
    input.value = 'kxqwer';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelectorAll('form')[1].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.join).toHaveBeenCalledWith('KXQWER', 1);
  });

  it('shows the code and lets the host start once both are connected', async () => {
    const { fixture, el } = await render();
    client.state.set(lobby([{ id: 1, name: 'Petru', connected: true }]));
    await fixture.whenStable();
    expect(el.querySelector('#matchCode')!.textContent).toContain('KXQWER');
    const start = [...el.querySelectorAll('button')].find((b) =>
      b.textContent!.includes('Start match'),
    )!;
    expect(start.disabled).toBe(true);

    client.state.set(
      lobby([
        { id: 1, name: 'Petru', connected: true },
        { id: 2, name: 'Ana', connected: true },
      ]),
    );
    await fixture.whenStable();
    expect(start.disabled).toBe(false);
    start.click();
    expect(client.start).toHaveBeenCalled();
  });

  it('lobby chat: shows the messages and sends one, clearing the box once accepted', async () => {
    const { fixture, el } = await render();
    const state = lobby([
      { id: 1, name: 'Petru', connected: true },
      { id: 2, name: 'Ana', connected: true },
    ]);
    client.state.set({
      ...state,
      chat: [
        { id: 1, playerId: 2, name: 'Ana', text: 'ready?', sentAt: '2026-11-22T15:00:00Z' },
        { id: 2, playerId: 1, name: 'Petru', text: 'almost', sentAt: '2026-11-22T15:00:05Z' },
      ],
    });
    await fixture.whenStable();
    const messages = [...el.querySelectorAll('#chatMessages li')].map((li) =>
      li.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(messages[0]).toContain('Ana');
    expect(messages[0]).toContain('ready?');
    expect(messages[1]).toContain('almost');
    expect(messages[1]).not.toContain('Petru'); // my own messages have no name

    const box = el.querySelector('#chatInput') as HTMLInputElement;
    box.value = '  go!  ';
    box.dispatchEvent(new Event('input'));
    client.say.mockResolvedValueOnce(state);
    box.form!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.say).toHaveBeenCalledWith('go!');
    await fixture.whenStable(); // the draft is cleared after say() resolves
    expect(box.value).toBe('');
  });

  it('chat keeps the draft when the server refuses the message', async () => {
    const { fixture, el } = await render();
    client.state.set(lobby([{ id: 1, name: 'Petru', connected: true }]));
    await fixture.whenStable();
    const box = el.querySelector('#chatInput') as HTMLInputElement;
    box.value = 'hello';
    box.dispatchEvent(new Event('input'));
    client.say.mockResolvedValueOnce(null);
    box.form!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(box.value).toBe('hello');
  });

  it('playing: only the turn player gets the answer box; the reveal shows on both', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([2])); // this device is Ana
    const { fixture, el } = await render();
    const playing: MatchState = {
      ...lobby([
        { id: 1, name: 'Petru', connected: true },
        { id: 2, name: 'Ana', connected: true },
      ]),
      status: 'playing',
      index: 0,
      total: 2,
      turnPlayerId: 1,
      card: {
        id: 7,
        question: 'Capital of Romania?',
        imagePath: null,
        moreImagePaths: [],
        imageCredit: null,
      },
    };
    client.state.set(playing);
    await fixture.whenStable();
    expect(el.querySelector('#onlineGuess')).toBeNull();
    expect(el.querySelector('#waiting')!.textContent).toContain('Waiting for Petru');

    client.state.set({ ...playing, turnPlayerId: 2 });
    await fixture.whenStable();
    const input = el.querySelector('#onlineGuess') as HTMLInputElement;
    input.value = 'Bucharest';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    input.closest('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.answer).toHaveBeenCalledWith('Bucharest');

    client.state.set({
      ...playing,
      turnPlayerId: 2,
      players: [
        { id: 1, name: 'Petru', score: 0, connected: true },
        { id: 2, name: 'Ana', score: 1, connected: true },
      ],
      reveal: {
        playerId: 2,
        guessed: 'Bucharest',
        correct: true,
        kind: 'exact',
        answer: 'Bucharest',
        infoUrl: null,
        notes: [],
      },
    });
    await fixture.whenStable();
    expect(el.querySelector('#verdict')!.textContent).toContain('Ana: ✓ Right!');
    expect(el.querySelector('[data-score="2"]')!.textContent).toContain('1');
  });

  it('finished: shows the winner', async () => {
    const { fixture, el } = await render();
    client.state.set({
      ...lobby([
        { id: 1, name: 'Petru', connected: true },
        { id: 2, name: 'Ana', connected: true },
      ]),
      status: 'finished',
      total: 2,
      winnerId: 2,
      players: [
        { id: 1, name: 'Petru', score: 0, connected: true },
        { id: 2, name: 'Ana', score: 1, connected: true },
      ],
    });
    await fixture.whenStable();
    expect(el.querySelector('#matchResult')!.textContent).toContain('🏆 Ana wins!');
    expect(el.querySelector('#matchResult')!.textContent).toContain('Petru 0 – 1 Ana');
  });

  it('keyboard: ↓ gives up on my turn, Enter moves on after the reveal', async () => {
    localStorage.setItem('flashcards.playerIds', JSON.stringify([2]));
    const { fixture, el } = await render();
    const playing: MatchState = {
      ...lobby([
        { id: 1, name: 'Petru', connected: true },
        { id: 2, name: 'Ana', connected: true },
      ]),
      status: 'playing',
      index: 0,
      total: 2,
      turnPlayerId: 2,
      card: { id: 7, question: 'Q', imagePath: null, moreImagePaths: [], imageCredit: null },
    };
    client.state.set(playing);
    await fixture.whenStable();
    const input = el.querySelector('#onlineGuess') as HTMLInputElement;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(client.answer).toHaveBeenCalledWith(null);

    client.state.set({
      ...playing,
      reveal: {
        playerId: 2,
        guessed: null,
        correct: false,
        kind: 'wrong',
        answer: 'A',
        infoUrl: null,
        notes: [],
      },
    });
    await fixture.whenStable();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(client.next).toHaveBeenCalled();
  });
});
