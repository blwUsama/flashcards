import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ImagePicker } from '../images/image-picker';
import { NotesEditor } from '../notes/notes-editor';
import { MoreImages } from '../images/more-images';
import { TagInput } from '../tags/tag-input';
import { Tag, TagMatch } from '../tags/tag';
import { TagsService } from '../tags/tags.service';
import { tagMatcher } from '../tags/graph';
import { Category } from '../categories/category';
import { CategoriesService } from '../categories/categories.service';
import { flattenTree, subtreeIds } from '../categories/tree';
import { Card } from './card';
import { CardsService } from './cards.service';

@Component({
  selector: 'app-card-list',
  imports: [FormsModule, ImagePicker, NotesEditor, MoreImages, TagInput],
  templateUrl: './card-list.html',
})
export class CardList {
  private readonly cardsService = inject(CardsService);
  private readonly categoriesService = inject(CategoriesService);
  private readonly tagsService = inject(TagsService);

  protected readonly allTags = signal<Tag[]>([]);
  /** Existing tag names, for suggestions while typing. */
  protected readonly tagNames = computed(() => this.allTags().map((t) => t.name));
  /** Show only cards under these tags (each includes the tags below it); empty = no tag filter. */
  protected readonly filterTags = signal<string[]>([]);
  protected readonly filterMatch = signal<TagMatch>('all');
  /** Only cards without any tag. */
  protected readonly untaggedOnly = signal(false);

  protected readonly categories = signal<Category[]>([]);
  /** Picker options in tree order, indented by depth. */
  protected readonly categoryOptions = computed(() =>
    flattenTree(this.categories()).map((row) => ({
      id: row.category.id,
      label: '\u00a0\u00a0\u00a0'.repeat(row.depth) + row.category.name,
    })),
  );
  private readonly categoryNames = computed(
    () => new Map(this.categories().map((c) => [c.id, c.name])),
  );

  protected readonly cards = signal<Card[]>([]);

  /** Which cards to list: every category ('all'), only uncategorized ('none'), or one category with its subcategories. */
  protected readonly filter = signal<'all' | 'none' | number>('all');
  /** How to order the list: the stored (shuffled) order from the API, newest first, or A–Z by answer. */
  protected readonly sort = signal<'stored' | 'newest' | 'az'>('stored');
  protected readonly visibleCards = computed(() => {
    const filter = this.filter();
    const ids = typeof filter === 'number' ? subtreeIds(this.categories(), filter) : null;
    const underTags = tagMatcher(this.allTags(), this.filterTags(), this.filterMatch());
    const untagged = this.untaggedOnly();
    const shown = this.cards().filter(
      (c) =>
        (filter === 'all'
          ? true
          : filter === 'none'
            ? c.categoryId === null
            : c.categoryId !== null && ids!.has(c.categoryId)) &&
        (untagged ? !c.tags?.length : underTags(c.tags ?? [])),
    );
    switch (this.sort()) {
      case 'newest':
        return [...shown].sort((a, b) => b.id - a.id);
      case 'az':
        return [...shown].sort((a, b) => a.answer.localeCompare(b.answer));
      default:
        return shown;
    }
  });
  protected readonly reshuffling = signal(false);

  /** New random stored order for every card, then reload the list in that order. */
  protected reshuffle() {
    if (!confirm('Reshuffle the stored order of all cards?')) return;
    this.reshuffling.set(true);
    this.cardsService.reshuffle().subscribe({
      next: () => {
        this.reshuffling.set(false);
        this.sort.set('stored');
        this.load();
      },
      error: () => {
        this.reshuffling.set(false);
        this.listError.set('Could not reshuffle the cards.');
      },
    });
  }
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);

  // Add-card form
  protected readonly question = signal('');
  protected readonly answer = signal('');
  protected readonly imagePath = signal<string | null>(null);
  protected readonly categoryId = signal<number | null>(null);
  protected readonly tags = signal<string[]>([]);
  protected readonly infoUrl = signal('');
  protected readonly notes = signal<string[]>([]);
  protected readonly moreImages = signal<string[]>([]);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);
  protected readonly canAdd = computed(
    () =>
      (!!this.question().trim() || !!this.imagePath()) && !!this.answer().trim() && !this.saving(),
  );

  // Inline edit (one card at a time)
  protected readonly editingId = signal<number | null>(null);
  protected readonly editQuestion = signal('');
  protected readonly editAnswer = signal('');
  protected readonly editImagePath = signal<string | null>(null);
  protected readonly editCategoryId = signal<number | null>(null);
  protected readonly editTags = signal<string[]>([]);
  protected readonly editInfoUrl = signal('');
  protected readonly editNotes = signal<string[]>([]);
  protected readonly editMoreImages = signal<string[]>([]);
  protected readonly canSaveEdit = computed(
    () => (!!this.editQuestion().trim() || !!this.editImagePath()) && !!this.editAnswer().trim(),
  );

  protected readonly listError = signal<string | null>(null);

  constructor() {
    this.load();
    this.categoriesService.list().subscribe((categories) => this.categories.set(categories));
    this.loadTags();
  }

  /** Reload tags (new names typed on a card become tags on save). */
  private loadTags() {
    this.tagsService.list().subscribe({ next: (tags) => this.allTags.set(tags), error: () => {} });
  }

  /** Clicking a tag on a card filters by it. */
  protected filterBy(tag: string) {
    this.untaggedOnly.set(false);
    if (!this.filterTags().some((t) => t.toLowerCase() === tag.toLowerCase()))
      this.filterTags.update((list) => [...list, tag]);
  }

  protected categoryName(id: number | null) {
    return id === null ? null : (this.categoryNames().get(id) ?? null);
  }

  protected add() {
    if (!this.canAdd()) return;
    this.saving.set(true);
    this.saveFailed.set(false);
    this.cardsService
      .create({
        question: this.question(),
        answer: this.answer(),
        imagePath: this.imagePath(),
        categoryId: this.categoryId(),
        tags: this.tags(),
        infoUrl: this.infoUrl().trim() || null,
        notes: cleanNotes(this.notes()),
        moreImagePaths: this.moreImages(),
      })
      .subscribe({
        next: (card) => {
          this.cards.update((cards) => [card, ...cards]);
          this.question.set('');
          this.answer.set('');
          this.imagePath.set(null);
          this.infoUrl.set('');
          this.notes.set([]);
          this.moreImages.set([]);
          this.saving.set(false);
          this.loadTags(); // keep the tags for the next card, but pick up new names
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
    this.editImagePath.set(card.imagePath);
    this.editCategoryId.set(card.categoryId);
    this.editTags.set([...(card.tags ?? [])]);
    this.editInfoUrl.set(card.infoUrl ?? '');
    this.editNotes.set([...(card.notes ?? [])]);
    this.editMoreImages.set([...(card.moreImagePaths ?? [])]);
    this.listError.set(null);
  }

  protected cancelEdit() {
    this.editingId.set(null);
  }

  protected saveEdit(id: number) {
    if (!this.canSaveEdit()) return;
    this.cardsService
      .update(id, {
        question: this.editQuestion(),
        answer: this.editAnswer(),
        imagePath: this.editImagePath(),
        categoryId: this.editCategoryId(),
        tags: this.editTags(),
        infoUrl: this.editInfoUrl().trim() || null,
        notes: cleanNotes(this.editNotes()),
        moreImagePaths: this.editMoreImages(),
      })
      .subscribe({
        next: (updated) => {
          this.cards.update((cards) => cards.map((c) => (c.id === updated.id ? updated : c)));
          this.editingId.set(null);
          this.loadTags();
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

/** Trimmed notes without empty ones. */
function cleanNotes(notes: string[]): string[] {
  return notes.map((n) => n.trim()).filter(Boolean);
}
