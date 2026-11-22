import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Category } from '../categories/category';
import { CategoriesService } from '../categories/categories.service';
import { flattenTree } from '../categories/tree';
import { Player } from '../players/player';
import { PlayersService } from '../players/players.service';
import { PlayerSelection } from '../players/player-selection';
import { MatchClient } from './match-client';
import { ImageCarousel } from '../images/image-carousel';
import { TagInput } from '../tags/tag-input';
import { TagMatch } from '../tags/tag';
import { TagsService } from '../tags/tags.service';

/** Online matches: host or join with a code, wait in the lobby, then play on two devices. */
@Component({
  selector: 'app-online-page',
  imports: [FormsModule, RouterLink, ImageCarousel, TagInput],
  templateUrl: './online-page.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class OnlinePage implements OnDestroy {
  protected readonly match = inject(MatchClient);
  private readonly selection = inject(PlayerSelection);

  protected readonly players = signal<Player[]>([]);
  protected readonly categories = signal<Category[]>([]);
  protected readonly categoryOptions = computed(() =>
    flattenTree(this.categories()).map((row) => ({
      id: row.category.id,
      label: '   '.repeat(row.depth) + row.category.name,
    })),
  );
  protected readonly sizeOptions = [5, 10, 20, 30, null];

  /** Who I am on this device (the player I created or joined as). */
  protected readonly myId = signal<number | null>(this.selection.playerIds()[0] ?? null);
  protected readonly categoryId = signal<number | null>(null);
  /** Host's tag filter (each tag includes the tags below it). */
  protected readonly tags = signal<string[]>([]);
  protected readonly tagMatch = signal<TagMatch>('all');
  protected readonly tagNames = signal<string[]>([]);
  protected readonly size = signal<number | null>(10);
  protected readonly code = signal('');
  protected readonly busy = signal(false);

  protected readonly state = this.match.state;
  protected readonly isHost = computed(() => this.state()?.hostId === this.myId());
  protected readonly canStart = computed(() => {
    const s = this.state();
    return !!s && this.isHost() && s.players.length === 2 && s.players.every((p) => p.connected);
  });

  constructor() {
    inject(PlayersService)
      .list()
      .subscribe((players) => {
        this.players.set(players);
        if (!players.some((p) => p.id === this.myId())) this.myId.set(players[0]?.id ?? null);
      });
    inject(CategoriesService)
      .list()
      .subscribe((categories) => this.categories.set(categories));
    inject(TagsService)
      .list()
      .subscribe({ next: (tags) => this.tagNames.set(tags.map((t) => t.name)), error: () => {} });
  }

  /** What the room plays, e.g. "All categories · Flags + Europe". */
  protected filterLabel(s: { categoryId: number | null; tags: string[]; matchAny: boolean }) {
    const tags = s.tags.join(s.matchAny ? ' or ' : ' + ');
    return s.categoryId === null && tags ? tags : [this.categoryName(s.categoryId), tags].filter(Boolean).join(' · ');
  }

  protected categoryName(id: number | null) {
    return id === null
      ? 'All categories'
      : (this.categories().find((c) => c.id === id)?.name ?? '?');
  }

  protected async run(action: () => Promise<unknown>) {
    this.busy.set(true);
    await action();
    this.busy.set(false);
  }

  protected create() {
    const me = this.myId();
    if (me === null) return;
    this.selection.set([me]);
    this.run(() =>
      this.match.create(me, this.categoryId(), this.size(), this.tags(), this.tagMatch()),
    );
  }

  protected join() {
    const me = this.myId();
    if (me === null || this.code().trim().length !== 6) return;
    this.selection.set([me]);
    this.run(() => this.match.join(this.code(), me));
  }

  protected start() {
    this.run(() => this.match.start());
  }

  // ---- playing ----
  protected readonly guess = signal('');
  protected readonly myTurn = computed(() => {
    const s = this.state();
    return !!s && s.status === 'playing' && s.turnPlayerId === this.myId() && !s.reveal;
  });
  protected readonly images = computed(() => {
    const card = this.state()?.card;
    return card?.imagePath ? [card.imagePath, ...card.moreImagePaths] : [];
  });

  private readonly guessInput = viewChild<ElementRef<HTMLInputElement>>('guessInput');
  private readonly focusOnTurn = effect(() => this.guessInput()?.nativeElement.focus());

  /**
   * Keyboard play, same keys as the quiz: Enter guesses (in the box), ↓ gives up, ↑ goes to the box,
   * Esc leaves it; after the reveal Enter or ↑ moves to the next card.
   */
  protected onKey(event: KeyboardEvent) {
    const s = this.state();
    if (!s || s.status !== 'playing') return;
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
    if (target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(target.tagName)) return;
    if (s.reveal && (event.key === 'Enter' || event.key === 'ArrowUp')) {
      event.preventDefault();
      if (!this.busy()) this.next();
    } else if (this.myTurn() && event.key === 'ArrowUp') {
      event.preventDefault();
      input?.focus();
    } else if (this.myTurn() && event.key === 'ArrowDown') {
      event.preventDefault();
      this.giveUp();
    }
  }

  protected playerName(id: number | null | undefined) {
    return this.state()?.players.find((p) => p.id === id)?.name ?? '?';
  }

  protected submit() {
    const guess = this.guess().trim();
    if (!guess || !this.myTurn()) return;
    this.run(async () => {
      await this.match.answer(guess);
      this.guess.set('');
    });
  }

  protected giveUp() {
    if (!this.myTurn()) return;
    this.run(() => this.match.answer(null));
  }

  protected next() {
    this.run(() => this.match.next());
  }

  protected leave() {
    this.run(() => this.match.leave());
  }

  ngOnDestroy() {
    void this.match.leave();
  }
}
