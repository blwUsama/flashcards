import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { Tag } from './tag';
import { TagsService } from './tags.service';
import { TagInput } from './tag-input';
import { OutlineRow, outline } from './graph';

/**
 * Manage the tag graph: which tags sit under which. A tag can have several parents (Dacia under Cars and under
 * Made in Romania); studying a tag includes everything below it.
 */
@Component({
  selector: 'app-tags-page',
  imports: [FormsModule, RouterLink, TagInput],
  templateUrl: './tags-page.html',
})
export class TagsPage {
  private readonly tagsService = inject(TagsService);

  protected readonly tags = signal<Tag[]>([]);
  protected readonly rows = computed(() => outline(this.tags()));
  protected readonly names = computed(() => this.tags().map((t) => t.name));
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  // New tag
  protected readonly newName = signal('');
  protected readonly newParents = signal<string[]>([]);

  // Editing one tag (by id; it may show on several rows)
  protected readonly editingId = signal<number | null>(null);
  protected readonly editName = signal('');
  protected readonly editParents = signal<string[]>([]);

  constructor() {
    this.load();
  }

  protected nameOf(id: number) {
    return this.tags().find((t) => t.id === id)?.name ?? '?';
  }

  /** The edit form shows on the first row of the tag being edited (a tag with two parents has two rows). */
  protected isEditing(row: OutlineRow) {
    return (
      this.editingId() === row.tag.id &&
      this.rows().find((r) => r.tag.id === row.tag.id)?.path === row.path
    );
  }

  /** Names of the row tag's other parents, e.g. "Made in Romania" on the Dacia row under Cars. */
  protected otherParents(row: OutlineRow) {
    const shownUnder = this.parentOf(row)?.id;
    return row.tag.parentIds
      .filter((id) => id !== shownUnder)
      .map((id) => this.nameOf(id))
      .join(', ');
  }

  /** The parent this row sits under (null for top-level rows). */
  protected parentOf(row: OutlineRow): Tag | null {
    const ids = row.path.split('/');
    return ids.length > 1 ? (this.tags().find((t) => t.id === Number(ids.at(-2))) ?? null) : null;
  }

  protected create() {
    const name = this.newName().trim();
    if (!name) return;
    const parentIds = this.idsFor(this.newParents());
    if (!parentIds) return;
    this.send(this.tagsService.create(name, parentIds), () => {
      this.newName.set('');
      this.newParents.set([]);
    });
  }

  protected startEdit(tag: Tag) {
    this.editingId.set(tag.id);
    this.editName.set(tag.name);
    this.editParents.set(tag.parentIds.map((id) => this.nameOf(id)));
    this.error.set(null);
  }

  protected cancelEdit() {
    this.editingId.set(null);
  }

  protected saveEdit() {
    const id = this.editingId();
    const parentIds = this.idsFor(this.editParents());
    if (id === null || !parentIds) return;
    this.send(this.tagsService.update(id, { name: this.editName().trim(), parentIds }), () =>
      this.editingId.set(null),
    );
  }

  /**
   * Puts a tag between this row's parent and the row's tag, e.g. Cars between Vehicles and Dacia:
   * Cars goes under Vehicles (an existing tag keeps its other parents), and Dacia goes under Cars instead of
   * Vehicles. Dacia's other parents stay. Cards keep their tags; Dacia cards now also count under Cars.
   */
  protected insertAbove(row: OutlineRow) {
    const parent = this.parentOf(row);
    if (!parent) return;
    const name = prompt(`Tag to put between "${parent.name}" and "${row.tag.name}":`)?.trim();
    if (!name) return;
    const existing = this.tags().find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing && (existing.id === row.tag.id || existing.id === parent.id)) {
      this.error.set('Pick a tag other than these two.');
      return;
    }
    const middle$ = existing
      ? this.tagsService.update(existing.id, {
          parentIds: [...new Set([...existing.parentIds, parent.id])],
        })
      : this.tagsService.create(name, [parent.id]);
    this.error.set(null);
    middle$.subscribe({
      next: (middle) => {
        const parentIds = row.tag.parentIds.map((id) => (id === parent.id ? middle.id : id));
        this.send(this.tagsService.update(row.tag.id, { parentIds: [...new Set(parentIds)] }));
      },
      error: (e) => this.fail(e),
    });
  }

  protected remove(tag: Tag) {
    const below = this.tags().filter((t) => t.parentIds.includes(tag.id)).length;
    const note = below ? ` The ${below} tag(s) under it move up to its parents.` : '';
    if (!confirm(`Delete the tag "${tag.name}"? It's removed from ${tag.cardCount} card(s).${note}`))
      return;
    this.send(this.tagsService.remove(tag.id));
  }

  /** Tag names → ids; reports unknown names (parents must already exist) and returns null. */
  private idsFor(names: string[]): number[] | null {
    const ids: number[] = [];
    for (const name of names) {
      const tag = this.tags().find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (!tag) {
        this.error.set(`There's no tag "${name}" yet. Create it first.`);
        return null;
      }
      ids.push(tag.id);
    }
    return ids;
  }

  /** Runs a change, then reloads the graph (counts and links can change everywhere). */
  private send(request: Observable<unknown>, done?: () => void) {
    this.error.set(null);
    request.subscribe({
      next: () => {
        done?.();
        this.load();
      },
      error: (e) => this.fail(e),
    });
  }

  private fail(e: { error?: { errors?: Record<string, string[]> } }) {
    const messages = Object.values(e?.error?.errors ?? {}).flat();
    this.error.set(messages[0] ?? 'Could not save the change.');
    this.load();
  }

  private load() {
    this.tagsService.list().subscribe({
      next: (tags) => {
        this.tags.set(tags);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Could not load tags. Is the API running?');
        this.loading.set(false);
      },
    });
  }
}
