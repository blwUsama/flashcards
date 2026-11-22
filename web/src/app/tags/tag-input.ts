import { Component, computed, input, model, signal } from '@angular/core';

let nextId = 0;

/**
 * Free-form tags as chips. Type a name and press Enter or comma (or leave the box) to add it; Backspace in an
 * empty box removes the last one. Existing tags are suggested while typing. Duplicates (ignoring case) are skipped.
 * Two-way binds the list: <app-tag-input [(tags)]="tags" [suggestions]="names" />
 * Uses a plain input (no ngModel) so it can sit inside other forms.
 */
@Component({
  selector: 'app-tag-input',
  host: { class: 'block' },
  template: `
    <div
      class="flex flex-wrap items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1.5 focus-within:border-blue-500"
    >
      @for (tag of tags(); track tag; let first = $first) {
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm"
          [class]="first ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-700'"
          [title]="first ? 'Main tag (used to mix cards in a session)' : ''"
        >
          {{ tag }}
          <button
            type="button"
            (click)="remove(tag)"
            [attr.aria-label]="'Remove ' + tag"
            class="leading-none opacity-70 hover:opacity-100"
          >
            ×
          </button>
        </span>
      }
      <input
        #box
        [attr.list]="listId"
        [value]="text()"
        (input)="onInput(box)"
        (keydown)="onKey($event, box)"
        (blur)="commit(box)"
        [placeholder]="tags().length ? '' : placeholder()"
        aria-label="Add a tag"
        class="min-w-32 flex-1 border-0 bg-transparent px-1 py-0.5 text-sm focus:outline-none"
      />
      <datalist [id]="listId">
        @for (name of options(); track name) {
          <option [value]="name"></option>
        }
      </datalist>
    </div>
  `,
})
export class TagInput {
  readonly tags = model<string[]>([]);
  /** Existing tag names to suggest. */
  readonly suggestions = input<string[]>([]);
  readonly placeholder = input('Add tags, e.g. Flags, Europe');

  protected readonly listId = `tag-suggestions-${nextId++}`;
  protected readonly text = signal('');
  /** Suggestions not already on the card. */
  protected readonly options = computed(() => {
    const taken = new Set(this.tags().map((t) => t.toLowerCase()));
    return this.suggestions().filter((s) => !taken.has(s.toLowerCase()));
  });

  protected onInput(box: HTMLInputElement) {
    // A comma (typed or pasted) ends a tag: "Europe, Flags" adds both.
    if (box.value.includes(',')) {
      const parts = box.value.split(',');
      const rest = parts.pop()!;
      parts.forEach((p) => this.add(p));
      box.value = rest;
    }
    this.text.set(box.value);
  }

  protected onKey(event: KeyboardEvent, box: HTMLInputElement) {
    if (event.key === 'Enter' && box.value.trim()) {
      event.preventDefault(); // don't submit the surrounding form
      this.commit(box);
    } else if (event.key === 'Backspace' && !box.value && this.tags().length) {
      this.tags.update((list) => list.slice(0, -1));
    }
  }

  protected commit(box: HTMLInputElement) {
    this.add(box.value);
    box.value = '';
    this.text.set('');
  }

  protected remove(tag: string) {
    this.tags.update((list) => list.filter((t) => t !== tag));
  }

  private add(raw: string) {
    const name = raw.trim().replace(/\s+/g, ' ');
    if (!name) return;
    // Use an existing tag's spelling when it matches ignoring case.
    const known = this.suggestions().find((s) => s.toLowerCase() === name.toLowerCase()) ?? name;
    if (this.tags().some((t) => t.toLowerCase() === known.toLowerCase())) return;
    this.tags.update((list) => [...list, known]);
  }
}
