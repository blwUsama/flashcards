import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { CategoriesService } from '../categories/categories.service';
import { CardsService } from '../cards/cards.service';
import { Card } from '../cards/card';
import { QuizService, Rating } from './quiz.service';
import { isCorrect } from './answer-match';
import { Player } from '../players/player';
import { PlayersService } from '../players/players.service';
import { PlayerSelection } from '../players/player-selection';

/** Max cards per study session (practice mode has no limit). */
export const SESSION_SIZE = 10;

@Component({
  selector: 'app-quiz',
  imports: [RouterLink, FormsModule],
  templateUrl: './quiz.html',
})
export class Quiz {
  private readonly quizService = inject(QuizService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly cardsService = inject(CardsService);
  private readonly playersService = inject(PlayersService);
  private readonly selection = inject(PlayerSelection);

  /** All players, for the "Playing as" picker. */
  protected readonly players = signal<Player[]>([]);
  /** Who answers (null = guest: nothing recorded). Ignores a remembered player that was deleted. */
  protected readonly playerId = computed(() => {
    const id = this.selection.playerIds()[0];
    return this.players().some((p) => p.id === id) ? id : null;
  });

  /**
   * Practice mode (?mode=practice): every card in the category and its subcategories, ignoring
   * the schedule. Answers aren't rated, so practising doesn't change when cards are due.
   */
  protected readonly practice = signal(false);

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

  // Current card: the typed guess, what was submitted, and whether it was right (null = not answered yet).
  protected readonly guess = signal('');
  protected readonly guessed = signal<string | null>(null);
  protected readonly verdict = signal<boolean | null>(null);
  protected readonly revealed = computed(() => this.verdict() !== null);

  /** Right/wrong for each card answered so far in this session. */
  protected readonly results = signal<boolean[]>([]);
  protected readonly correctCount = computed(() => this.results().filter(Boolean).length);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);

  protected readonly current = computed(() => this.session()[this.index()] ?? null);
  protected readonly done = computed(
    () => this.session().length > 0 && this.index() >= this.session().length,
  );

  private readonly guessInput = viewChild<ElementRef<HTMLInputElement>>('guessInput');

  constructor() {
    // Focus the answer box whenever a new card shows it.
    effect(() => this.guessInput()?.nativeElement.focus());
    this.playersService.list().subscribe((players) => this.players.set(players));

    // Re-runs when only the query string changes (e.g. switching category on /quiz).
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        const id = Number(params.get('category'));
        this.categoryId.set(Number.isInteger(id) && id > 0 ? id : null);
        this.practice.set(params.get('mode') === 'practice');
        this.loadCategoryName();
        this.start();
      });
  }

  /** Loads the cards (due ones, or all of them in practice mode) and starts a new session. */
  protected start() {
    this.loading.set(true);
    this.loadFailed.set(false);
    const cards$ = this.practice()
      ? this.cardsService.list(this.categoryId())
      : this.quizService.due(this.categoryId());
    cards$.subscribe({
      next: (cards) => {
        this.session.set(shuffle(this.practice() ? cards : cards.slice(0, SESSION_SIZE)));
        this.index.set(0);
        this.results.set([]);
        this.resetCard();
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

  /** Checks the typed answer. */
  protected check() {
    const card = this.current();
    const guess = this.guess().trim();
    if (!card || !guess || this.revealed()) return;
    this.guessed.set(guess);
    this.verdict.set(isCorrect(guess, card.answer));
  }

  /** Reveal without guessing — counts as wrong. */
  protected giveUp() {
    this.guessed.set(null);
    this.verdict.set(false);
  }

  /** The rating to highlight after checking: Good if right, Forgot if wrong. */
  protected readonly suggestedRating = computed<Rating | null>(() =>
    this.verdict() === null ? null : this.verdict() ? 'good' : 'forgot',
  );

  /** Override when the checker was too strict (e.g. a synonym). */
  protected countAsRight() {
    this.verdict.set(true);
  }

  private resetCard() {
    this.guess.set('');
    this.guessed.set(null);
    this.verdict.set(null);
  }

  protected choosePlayer(id: number | null) {
    this.selection.set(id === null ? [] : [id]);
  }

  /** Records the current card's result (and the player's attempt) and moves to the next one. */
  private advance() {
    const card = this.current();
    const playerId = this.playerId();
    if (card && playerId !== null) {
      this.playersService
        .recordAttempt({
          playerId,
          cardId: card.id,
          correct: this.verdict() ?? false,
          mode: this.practice() ? 'practice' : 'study',
        })
        .subscribe({ error: () => {} }); // stats are best-effort; never block the quiz
    }
    this.results.update((r) => [...r, this.verdict() ?? false]);
    this.index.update((i) => i + 1);
    this.resetCard();
  }

  /** Go through the same cards again (reshuffled), unrated, so the schedule isn't touched. */
  protected retake() {
    this.practice.set(true);
    this.session.update((cards) => shuffle(cards));
    this.index.set(0);
    this.results.set([]);
    this.resetCard();
  }

  /** Practice mode: move on without rating. */
  protected next() {
    this.advance();
  }

  protected rate(rating: Rating) {
    const card = this.current();
    if (!card || this.saving()) return;
    this.saving.set(true);
    this.saveFailed.set(false);
    this.quizService.review(card.id, rating).subscribe({
      next: () => {
        this.saving.set(false);
        this.advance();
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
