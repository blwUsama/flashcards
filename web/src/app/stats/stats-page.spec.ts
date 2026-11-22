import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { StatsPage } from './stats-page';

describe('StatsPage', () => {
  it("shows the first player's stats and head-to-head", async () => {
    TestBed.configureTestingModule({
      imports: [StatsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(StatsPage);
    http.expectOne('/api/players').flush([
      { id: 1, name: 'Petru', createdAt: '' },
      { id: 2, name: 'Ana', createdAt: '' },
    ]);
    http.expectOne('/api/players/1/stats').flush({
      playerId: 1,
      name: 'Petru',
      answered: 10,
      correct: 7,
      accuracy: 70,
      bestStreak: 4,
      currentStreak: 1,
      lastPlayed: null,
      last7Days: [{ date: '2026-11-22', answered: 10, correct: 7 }],
      byTag: [
        { name: 'Women in history', answered: 10, correct: 7 },
        { name: null, answered: 2, correct: 1 },
      ],
      hardestCards: [{ cardId: 3, answer: 'Cleopatra', imagePath: null, answered: 3, correct: 1 }],
      games: { played: 3, won: 2, lost: 1, tied: 0 },
    });
    http
      .expectOne(
        (r) =>
          r.url === '/api/players/head-to-head' &&
          r.params.get('a') === '1' &&
          r.params.get('b') === '2',
      )
      .flush({ playerA: 1, playerB: 2, games: 3, aWins: 2, bWins: 1, ties: 0 });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

    expect(text).toContain('70%');
    expect(text).toContain('best streak (now 1)');
    expect(text).toContain('2–1');
    expect(text).toContain('Women in history');
    expect(text).toContain('Untagged');
    expect(text).toContain('Cleopatra');
    expect(text).toContain('2 wrong of 3');
    expect(text).toContain('Petru vs Ana · 3 games');
  });
});
