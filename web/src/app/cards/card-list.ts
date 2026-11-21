import { Component, inject, signal } from '@angular/core';
import { Card } from './card';
import { CardsService } from './cards.service';

@Component({
  selector: 'app-card-list',
  templateUrl: './card-list.html',
})
export class CardList {
  private readonly cardsService = inject(CardsService);

  protected readonly cards = signal<Card[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  constructor() {
    this.load();
  }

  private load() {
    this.cardsService.list().subscribe({
      next: (cards) => {
        this.cards.set(cards);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }
}
