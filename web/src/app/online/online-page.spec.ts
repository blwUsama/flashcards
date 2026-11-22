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
    leave: vi.fn().mockResolvedValue(undefined),
  };
}

const lobby = (players: { id: number; name: string; connected: boolean }[]): MatchState => ({
  code: 'KXQWER',
  status: 'lobby',
  categoryId: null,
  size: 10,
  hostId: 1,
  players: players.map((p) => ({ ...p, score: 0 })),
  index: 0,
  total: 0,
  turnPlayerId: null,
  card: null,
  reveal: null,
  winnerId: null,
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
    http.expectOne('/api/categories').flush([]);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  afterEach(() => localStorage.clear());

  it('hosts a match as the chosen player', async () => {
    const { fixture, el } = await render();
    el.querySelectorAll('form')[0].dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(client.create).toHaveBeenCalledWith(1, null, 10);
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
});
