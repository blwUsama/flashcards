import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from '../cards/card';
import { CardsService } from '../cards/cards.service';

/** Max cards per study session. */
export const SESSION_SIZE = 10;

@Component({
  selector: 'app-quiz',
  imports: [RouterLink],
  templateUrl: './quiz.html',
})
export class Quiz {
  private readonly cardsService = inject(CardsService);
  private allCards: Card[] = [];

  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  /** Cards in this session, in the order they'll be asked. */
  protected readonly session = signal<Card[]>([]);
  protected readonly index = signal(0);
  protected readonly revealed = signal(false);

  protected readonly current = computed(() => this.session()[this.index()] ?? null);
  protected readonly done = computed(
    () => this.session().length > 0 && this.index() >= this.session().length,
  );

  constructor() {
    this.cardsService.list().subscribe({
      next: (cards) => {
        this.allCards = cards;
        this.start();
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected start() {
    this.session.set(shuffle(this.allCards).slice(0, SESSION_SIZE));
    this.index.set(0);
    this.revealed.set(false);
  }

  protected reveal() {
    this.revealed.set(true);
  }

  protected next() {
    this.index.update((i) => i + 1);
    this.revealed.set(false);
  }
}

/** Fisher–Yates shuffle; returns a new array. */
function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
