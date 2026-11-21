import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CategoriesService } from '../categories/categories.service';
import { Card } from '../cards/card';
import { QuizService, Rating } from './quiz.service';

/** Max cards per study session. */
export const SESSION_SIZE = 10;

@Component({
  selector: 'app-quiz',
  imports: [RouterLink],
  templateUrl: './quiz.html',
})
export class Quiz {
  private readonly quizService = inject(QuizService);
  private readonly categoriesService = inject(CategoriesService);

  /** Category being studied (from ?category=), null = all categories. */
  protected readonly categoryId = signal<number | null>(null);
  protected readonly categoryName = signal<string | null>(null);

  protected readonly ratings: { value: Rating; label: string; classes: string }[] = [
    { value: 'forgot', label: 'Forgot', classes: 'bg-red-600 hover:bg-red-700' },
    { value: 'hard', label: 'Hard', classes: 'bg-amber-500 hover:bg-amber-600' },
    { value: 'good', label: 'Good', classes: 'bg-green-600 hover:bg-green-700' },
    { value: 'easy', label: 'Easy', classes: 'bg-blue-600 hover:bg-blue-700' },
  ];

  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  /** Cards in this session, in the order they'll be asked. */
  protected readonly session = signal<Card[]>([]);
  protected readonly index = signal(0);
  protected readonly revealed = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);

  protected readonly current = computed(() => this.session()[this.index()] ?? null);
  protected readonly done = computed(
    () => this.session().length > 0 && this.index() >= this.session().length,
  );

  constructor() {
    // Re-runs when only the query string changes (e.g. switching category on /quiz).
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = Number(params.get('category'));
        this.categoryId.set(Number.isInteger(id) && id > 0 ? id : null);
        this.loadCategoryName();
        this.start();
      });
  }

  /** Loads the cards that are due and starts a new session. */
  protected start() {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.quizService.due(this.categoryId()).subscribe({
      next: (due) => {
        this.session.set(shuffle(due.slice(0, SESSION_SIZE)));
        this.index.set(0);
        this.revealed.set(false);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  private loadCategoryName() {
    const id = this.categoryId();
    this.categoryName.set(null);
    if (id === null) return;
    this.categoriesService
      .list()
      .subscribe((list) => this.categoryName.set(list.find((c) => c.id === id)?.name ?? null));
  }

  protected reveal() {
    this.revealed.set(true);
  }

  protected rate(rating: Rating) {
    const card = this.current();
    if (!card || this.saving()) return;
    this.saving.set(true);
    this.saveFailed.set(false);
    this.quizService.review(card.id, rating).subscribe({
      next: () => {
        this.saving.set(false);
        this.index.update((i) => i + 1);
        this.revealed.set(false);
      },
      error: () => {
        this.saving.set(false);
        this.saveFailed.set(true);
      },
    });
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
