import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Card } from '../cards/card';
import { CardsService } from '../cards/cards.service';

@Component({
  selector: 'app-quiz',
  imports: [RouterLink],
  templateUrl: './quiz.html',
})
export class Quiz {
  private readonly cardsService = inject(CardsService);

  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly current = signal<Card | null>(null);
  protected readonly revealed = signal(false);

  constructor() {
    this.cardsService.list().subscribe({
      next: (cards) => {
        this.current.set(cards.length ? cards[Math.floor(Math.random() * cards.length)] : null);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  protected reveal() {
    this.revealed.set(true);
  }
}
