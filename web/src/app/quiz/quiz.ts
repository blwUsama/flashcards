import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { Category } from '../categories/category';
import { flattenTree } from '../categories/tree';
import { CategoriesService } from '../categories/categories.service';
import { Tag, TagMatch } from '../tags/tag';
import { TagsService } from '../tags/tags.service';
import { TagInput } from '../tags/tag-input';
import { CardsService, MatchKind } from '../cards/cards.service';
import { Card } from '../cards/card';
import { QuizService, Rating } from './quiz.service';
import { Player } from '../players/player';
import { PlayersService } from '../players/players.service';
import { PlayerSelection } from '../players/player-selection';
import { GamesService } from './games.service';
import { balance, interleave, pickDue, shuffle } from './session';
import { ImageCarousel } from '../images/image-carousel';
import { TranslatePipe } from '../i18n/i18n';

/** Max cards per study session (practice mode has no limit). */
export const SESSION_SIZE = 10;

/** Choices for "Cards per session" (null = all). */
export const SESSION_SIZE_OPTIONS: (number | null)[] = [5, 10, 20, 30, 50, null];
const SESSION_SIZE_KEY = 'flashcards.sessionSize';

@Component({
  selector: 'app-quiz',
  imports: [RouterLink, FormsModule, ImageCarousel, TranslatePipe, TagInput],
  templateUrl: './quiz.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Quiz {
  private readonly quizService = inject(QuizService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly cardsService = inject(CardsService);
  private readonly playersService = inject(PlayersService);
  private readonly selection = inject(PlayerSelection);
  private readonly gamesService = inject(GamesService);

  /** All players, for the pickers. */
  protected readonly players = signal<Player[]>([]);
  /** Remembered players that still exist (deleted ones are ignored). */
  private readonly selectedIds = computed(() =>
    this.selection.playerIds().filter((id) => this.players().some((p) => p.id === id)),
  );
  /** First player (null = guest: nothing recorded). */
  protected readonly playerId = computed(() => this.selectedIds()[0] ?? null);
  /** Opponent (null = solo). Works in study and practice mode. */
  protected readonly opponentId = computed(() => this.selectedIds()[1] ?? null);
  /** Players taking turns in this session: [], [a] or [a, b]. */
  protected readonly activePlayers = computed(() =>
    [this.playerId(), this.opponentId()].filter((id): id is number => id !== null),
  );
  protected readonly twoPlayer = computed(() => this.activePlayers().length === 2);
  /** Whose turn it is: players alternate cards. */
  protected readonly turnPlayerId = computed(() => {
    const active = this.activePlayers();
    return active.length ? active[this.index() % active.length] : null;
  });
  /** Live score per active player. */
  protected readonly scores = computed(() =>
    this.activePlayers().map((id) => ({
      id,
      name: this.playerName(id),
      correct: this.results().filter((r) => r.playerId === id && r.correct).length,
    })),
  );
  /** Winner's id after a 2-player game (null = tie or not finished). */
  protected readonly winnerId = computed(() => {
    const [a, b] = this.scores();
    if (!this.done() || !b || a.correct === b.correct) return null;
    return a.correct > b.correct ? a.id : b.id;
  });
  /** Current game on the server (null = guest). */
  private gameId: number | null = null;

  /**
   * Practice mode (?mode=practice): every card in the category and its subcategories, ignoring
   * the schedule. Answers aren't rated, so practising doesn't change when cards are due.
   */
  protected readonly practice = signal(false);

  /** Category being studied (from ?category=), null = all categories. */
  protected readonly categoryId = signal<number | null>(null);
  /** All categories, for the picker (tree order, indented). */
  protected readonly categories = signal<Category[]>([]);
  protected readonly categoryOptions = computed(() =>
    flattenTree(this.categories()).map((row) => ({
      id: row.category.id,
      label: '\u00a0\u00a0\u00a0'.repeat(row.depth) + row.category.name,
    })),
  );
  protected readonly categoryName = computed(
    () => this.categories().find((c) => c.id === this.categoryId())?.name ?? null,
  );

  /** Tags being studied (from ?tag=a&tag=b); each includes the tags below it. Empty = no tag filter. */
  protected readonly selectedTags = signal<string[]>([]);
  /** all = cards under every selected tag, any = under at least one (?match=any). */
  protected readonly tagMatch = signal<TagMatch>('all');
  protected readonly allTags = signal<Tag[]>([]);
  protected readonly tagNames = computed(() => this.allTags().map((t) => t.name));
  /** Heading after "Quiz ·": the category and/or the tags ("Flags + Europe", "Flags or Europe"). */
  protected readonly filterLabel = computed(() => {
    const tags = this.selectedTags().join(this.tagMatch() === 'any' ? ' or ' : ' + ');
    return [this.categoryName(), tags].filter(Boolean).join(' · ') || null;
  });
  private readonly router = inject(Router);

  protected readonly ratings: { value: Rating; label: string; classes: string }[] = [
    { value: 'forgot', label: 'Forgot', classes: 'bg-red-600 hover:bg-red-700' },
    { value: 'hard', label: 'Hard', classes: 'bg-amber-500 hover:bg-amber-600' },
    { value: 'good', label: 'Good', classes: 'bg-green-600 hover:bg-green-700' },
    { value: 'easy', label: 'Easy', classes: 'bg-blue-600 hover:bg-blue-700' },
  ];

  /** How many cards per session; undefined = not chosen yet (study 10, practice all). */
  private readonly chosenSize = signal<number | null | undefined>(loadSessionSize());
  protected readonly sessionSize = computed(() => {
    const chosen = this.chosenSize();
    return chosen !== undefined ? chosen : this.practice() ? null : SESSION_SIZE;
  });
  protected readonly sizeOptions = SESSION_SIZE_OPTIONS;

  /** Pick the number of cards; starts a new session with that many. */
  protected chooseSessionSize(size: number | null) {
    this.chosenSize.set(size);
    try {
      localStorage.setItem(SESSION_SIZE_KEY, JSON.stringify(size));
    } catch {
      // not remembered if storage is unavailable
    }
    this.start();
  }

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

  /** Who answered each card so far in this session, and whether they got it right. */
  protected readonly results = signal<{ playerId: number | null; correct: boolean }[]>([]);
  protected readonly correctCount = computed(() => this.results().filter((r) => r.correct).length);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);

  protected readonly current = computed(() => this.session()[this.index()] ?? null);
  /** All images of the current card: the main one first, then the extra ones. */
  protected readonly currentImages = computed(() => {
    const card = this.current();
    return card?.imagePath ? [card.imagePath, ...(card.moreImagePaths ?? [])] : [];
  });
  protected readonly done = computed(
    () => this.session().length > 0 && this.index() >= this.session().length,
  );

  private readonly guessInput = viewChild<ElementRef<HTMLInputElement>>('guessInput');

  constructor() {
    // Focus the answer box whenever a new card shows it.
    effect(() => this.guessInput()?.nativeElement.focus());
    this.categoriesService.list().subscribe({
      next: (categories) => this.categories.set(categories),
      error: () => {},
    });
    inject(TagsService)
      .list()
      .subscribe({ next: (tags) => this.allTags.set(tags), error: () => {} });
    const route = inject(ActivatedRoute);
    const destroyed = takeUntilDestroyed<ParamMap>();

    // Players first (the game needs them), then react to the query string — it re-runs when only
    // the query changes (e.g. switching category on /quiz).
    this.playersService.list().subscribe({
      next: (players) => this.players.set(players),
      error: () => this.players.set([]),
      complete: () =>
        route.queryParamMap.pipe(destroyed).subscribe((params) => {
          const id = Number(params.get('category'));
          this.categoryId.set(Number.isInteger(id) && id > 0 ? id : null);
          this.selectedTags.set(params.getAll('tag'));
          this.tagMatch.set(params.get('match') === 'any' ? 'any' : 'all');
          this.practice.set(params.get('mode') === 'practice');
          this.start();
        }),
    });
  }

  protected playerName(id: number | null) {
    return this.players().find((p) => p.id === id)?.name ?? 'Guest';
  }

  /** Loads the cards (due ones, or all of them in practice mode) and starts a new session. */
  protected start() {
    this.loading.set(true);
    this.loadFailed.set(false);
    const cards$ = this.practice()
      ? this.cardsService.list(this.categoryId(), this.selectedTags(), this.tagMatch())
      : this.quizService.due(this.categoryId(), this.selectedTags(), this.tagMatch());
    cards$.subscribe({
      next: (cards) => {
        const size = this.sessionSize();
        // Equal share per category. Study: most overdue first within each category; practice: random.
        // Then the categories are mixed through the session.
        const ordered = this.practice() ? shuffle(cards) : pickDue(cards, null);
        const picked = interleave(balance(ordered, size));
        this.beginSession(picked);
        this.loading.set(false);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  /** Switch category from the quiz page (keeps the tags and study/practice mode). */
  protected chooseCategory(id: number | null) {
    this.navigate({ category: id });
  }

  /** Change the tag filter from the quiz page; starts a new session with those cards. */
  protected chooseTags(tags: string[]) {
    this.navigate({ tag: tags.length ? tags : null });
  }

  protected chooseTagMatch(match: TagMatch) {
    this.navigate({ match: match === 'any' ? 'any' : null });
  }

  /** Updates the query string (null removes a param); the subscription in the constructor restarts the session. */
  private navigate(changes: Record<string, unknown>) {
    this.router.navigate(['/quiz'], { queryParams: changes, queryParamsHandling: 'merge' });
  }

  /** Checks the typed answer. */
  /** Why a right answer was accepted (shown when it wasn't an exact match). */
  protected readonly matchKind = signal<MatchKind | null>(null);
  protected readonly checking = signal(false);
  protected readonly matchLabel: Record<MatchKind, string> = {
    exact: 'exact',
    alternative: 'alternative answer',
    wordOrder: 'word order',
    typo: 'small typo',
    wrong: 'wrong',
  };
  protected readonly checkFailed = signal(false);

  /** Checks the typed answer on the server (same matcher as online matches). */
  protected check() {
    const card = this.current();
    const guess = this.guess().trim();
    if (!card || !guess || this.revealed() || this.checking()) return;
    this.checking.set(true);
    this.checkFailed.set(false);
    this.cardsService.check(card.id, guess).subscribe({
      next: (result) => {
        this.checking.set(false);
        if (this.current()?.id !== card.id) return; // moved on meanwhile
        this.guessed.set(guess);
        this.matchKind.set(result.correct ? result.kind : null);
        this.verdict.set(result.correct);
      },
      error: () => {
        this.checking.set(false);
        this.checkFailed.set(true);
      },
    });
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
    this.matchKind.set(null);
    this.checkFailed.set(false);
  }

  /** Sets up a session with these cards and starts a game for the active players. */
  private beginSession(cards: Card[]) {
    // 2 players: an even number of cards so both get the same number of turns.
    const fair =
      this.twoPlayer() && cards.length > 1
        ? cards.slice(0, cards.length - (cards.length % 2))
        : cards;
    this.stopSimulation();
    this.simulated.set(false);
    this.session.set(fair);
    this.index.set(0);
    this.resetCard();
    this.startGame();
  }

  /** Starts a new game (and score) for the active players from the current card on. */
  private startGame() {
    this.results.set([]);
    this.gameId = null;
    const playerIds = this.activePlayers();
    if (playerIds.length && this.session().length) {
      this.gamesService
        .start({
          playerIds,
          categoryId: this.categoryId(),
          tags: this.selectedTags(),
          match: this.tagMatch(),
          mode: this.practice() ? 'practice' : 'study',
        })
        .subscribe({ next: (game) => (this.gameId = game.id), error: () => {} });
    }
  }

  protected choosePlayer(id: number | null) {
    const opponent = this.selection.playerIds()[1];
    this.selection.set(
      id === null ? [] : opponent !== undefined && opponent !== id ? [id, opponent] : [id],
    );
    this.restartIfStarted();
  }

  protected chooseOpponent(id: number | null) {
    const first = this.playerId();
    if (first === null) return;
    this.selection.set(id === null || id === first ? [first] : [first, id]);
    this.restartIfStarted();
  }

  /**
   * Changing players mid-session keeps the current card and whatever you've typed;
   * only the game and score start fresh for the new line-up.
   */
  private restartIfStarted() {
    if (!this.loading() && this.session().length && !this.done()) this.startGame();
  }

  /** Records the current card's result (and the player's attempt) and moves to the next one. */
  private advance(record = true) {
    const card = this.current();
    const playerId = this.turnPlayerId();
    const correct = this.verdict() ?? false;
    if (record && card && playerId !== null) {
      this.playersService
        .recordAttempt({
          playerId,
          cardId: card.id,
          correct,
          mode: this.practice() ? 'practice' : 'study',
          gameId: this.gameId,
        })
        .subscribe({ error: () => {} }); // stats are best-effort; never block the quiz
    }
    this.results.update((r) => [...r, { playerId, correct }]);
    this.index.update((i) => i + 1);
    this.resetCard();
    if (record && this.done() && this.gameId !== null) {
      this.gamesService.finish(this.gameId).subscribe({ error: () => {} });
    }
  }

  // --- Simulation: plays the session by itself to check which cards come up (nothing is saved) ------

  protected readonly simMode = signal<'all' | 'random'>('all');
  protected readonly simSpeed = signal(400);
  protected readonly simulating = signal(false);
  /** True once a simulation ran in this session, to show its summary on the done screen. */
  protected readonly simulated = signal(false);
  private simTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly stopOnDestroy = inject(DestroyRef).onDestroy(() => this.stopSimulation());

  /** Cards seen so far, counted per category (A–Z), for the summary. */
  protected readonly simSummary = computed(() => {
    const seen = this.session().slice(0, this.index());
    const counts = new Map<string, number>();
    for (const card of seen) {
      const name = this.categories().find((c) => c.id === card.categoryId)?.name ?? 'Uncategorized';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  protected startSimulation() {
    if (!this.current() || this.done() || this.simulating()) return;
    this.gameId = null; // a simulated run never touches the saved game
    this.simulating.set(true);
    this.simulated.set(true);
    this.simStep();
  }

  protected stopSimulation() {
    if (this.simTimer) clearTimeout(this.simTimer);
    this.simTimer = null;
    this.simulating.set(false);
  }

  private simStep() {
    if (!this.simulating()) return;
    const card = this.current();
    if (!card || this.done()) {
      this.stopSimulation();
      return;
    }
    if (!this.revealed()) {
      const correct = this.simMode() === 'all' || Math.random() < 0.5;
      this.guessed.set(correct ? card.answer : '(simulated wrong guess)');
      this.matchKind.set(correct ? 'exact' : null);
      this.verdict.set(correct);
    } else {
      this.advance(false); // no review, no attempt, no game
    }
    this.simTimer = setTimeout(() => this.simStep(), this.simSpeed());
  }

  /** Go through the same cards again (reshuffled), unrated, so the schedule isn't touched. */
  protected retake() {
    this.practice.set(true);
    this.beginSession(shuffle(this.session()));
  }

  /** Practice mode: move on without rating. */
  // --- Swipe / arrow-key controls (after the answer is shown) ---------------------------------

  /** Horizontal/vertical drag offset while swiping, for the card to follow the finger. */
  protected readonly drag = signal({ x: 0, y: 0 });
  private dragStart: { x: number; y: number } | null = null;

  /** right = I got it right, left = I got it wrong, up = keep the checker's verdict. Then next card. */
  protected swipe(direction: 'left' | 'right' | 'up') {
    if (!this.revealed() || this.saving()) return;
    if (direction === 'right') this.verdict.set(true);
    if (direction === 'left') this.verdict.set(false);
    if (this.practice()) this.next();
    else this.rate(this.suggestedRating() ?? 'forgot');
  }

  protected onPointerDown(event: PointerEvent) {
    if (!this.revealed()) return;
    this.dragStart = { x: event.clientX, y: event.clientY };
  }

  protected onPointerMove(event: PointerEvent) {
    if (!this.dragStart) return;
    this.drag.set({
      x: event.clientX - this.dragStart.x,
      y: Math.min(0, event.clientY - this.dragStart.y),
    });
  }

  protected onPointerUp() {
    if (!this.dragStart) return;
    const { x, y } = this.drag();
    this.dragStart = null;
    this.drag.set({ x: 0, y: 0 });
    const threshold = 80;
    if (Math.abs(x) >= threshold && Math.abs(x) > Math.abs(y)) this.swipe(x > 0 ? 'right' : 'left');
    else if (-y >= threshold) this.swipe('up');
  }

  /**
   * Keyboard play, all around the arrow keys:
   *   before the answer: ↑ focus the answer box, ↓ give up, Enter (in the box) guess, Esc leave the box
   *   after the answer:  → right, ← wrong, ↑ or Enter next (keeping the verdict)
   */
  protected onKey(event: KeyboardEvent) {
    if (this.simulating()) return;
    const target = event.target as HTMLElement | null;
    const input = this.guessInput()?.nativeElement;
    if (input && target === input) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.giveUp();
      } else if (event.key === 'Escape') {
        input.blur();
      }
      return;
    }
    if (
      target &&
      ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName) &&
      event.key === 'Enter'
    )
      return;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    if (!this.current() || this.done()) return;

    if (!this.revealed()) {
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        input?.focus();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        this.giveUp();
      }
      return;
    }
    const direction = (
      { ArrowRight: 'right', ArrowLeft: 'left', ArrowUp: 'up', Enter: 'up' } as const
    )[event.key as 'ArrowRight' | 'ArrowLeft' | 'ArrowUp' | 'Enter'];
    if (direction) {
      event.preventDefault();
      this.swipe(direction);
    }
  }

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

function loadSessionSize(): number | null | undefined {
  try {
    const raw = localStorage.getItem(SESSION_SIZE_KEY);
    if (raw === null) return undefined;
    const value = JSON.parse(raw);
    return value === null || SESSION_SIZE_OPTIONS.includes(value) ? value : undefined;
  } catch {
    return undefined;
  }
}
