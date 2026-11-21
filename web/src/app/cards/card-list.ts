import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Card } from './card';
import { CardsService } from './cards.service';

@Component({
  selector: 'app-card-list',
  imports: [FormsModule],
  templateUrl: './card-list.html',
})
export class CardList {
  private readonly cardsService = inject(CardsService);

  protected readonly cards = signal<Card[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  // Add-card form
  protected readonly question = signal('');
  protected readonly answer = signal('');
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);
  protected readonly canAdd = computed(
    () => !!this.question().trim() && !!this.answer().trim() && !this.saving(),
  );

  constructor() {
    this.load();
  }

  protected add() {
    if (!this.canAdd()) return;
    this.saving.set(true);
    this.saveFailed.set(false);
    this.cardsService.create({ question: this.question(), answer: this.answer() }).subscribe({
      next: (card) => {
        this.cards.update((cards) => [card, ...cards]);
        this.question.set('');
        this.answer.set('');
        this.saving.set(false);
      },
      error: () => {
        this.saveFailed.set(true);
        this.saving.set(false);
      },
    });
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
