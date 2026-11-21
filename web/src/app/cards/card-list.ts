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

  // Inline edit (one card at a time)
  protected readonly editingId = signal<number | null>(null);
  protected readonly editQuestion = signal('');
  protected readonly editAnswer = signal('');
  protected readonly canSaveEdit = computed(
    () => !!this.editQuestion().trim() && !!this.editAnswer().trim(),
  );

  protected readonly listError = signal<string | null>(null);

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

  protected startEdit(card: Card) {
    this.editingId.set(card.id);
    this.editQuestion.set(card.question);
    this.editAnswer.set(card.answer);
    this.listError.set(null);
  }

  protected cancelEdit() {
    this.editingId.set(null);
  }

  protected saveEdit(id: number) {
    if (!this.canSaveEdit()) return;
    this.cardsService
      .update(id, { question: this.editQuestion(), answer: this.editAnswer() })
      .subscribe({
        next: (updated) => {
          this.cards.update((cards) => cards.map((c) => (c.id === updated.id ? updated : c)));
          this.editingId.set(null);
        },
        error: () => this.listError.set('Could not save your changes.'),
      });
  }

  protected remove(card: Card) {
    if (!confirm(`Delete "${card.question}"?`)) return;
    this.listError.set(null);
    this.cardsService.remove(card.id).subscribe({
      next: () => this.cards.update((cards) => cards.filter((c) => c.id !== card.id)),
      error: () => this.listError.set('Could not delete the card.'),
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
