import { Component, model } from '@angular/core';

/**
 * Edit a list of notes (any length). Two-way binds the list: <app-notes-editor [(notes)]="notes" />
 * Uses plain inputs (no ngModel) so it can sit inside other forms.
 */
@Component({
  selector: 'app-notes-editor',
  host: { class: 'block' },
  template: `
    @for (note of notes(); track $index) {
      <div class="mb-2 flex items-start gap-2">
        <textarea
          rows="2"
          [value]="note"
          (input)="update($index, $any($event.target).value)"
          placeholder="Note (any length)"
          class="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        ></textarea>
        <button
          type="button"
          (click)="remove($index)"
          class="mt-2 text-sm text-red-600 hover:underline"
        >
          Remove
        </button>
      </div>
    }
    <button type="button" (click)="add()" class="text-sm text-blue-600 hover:underline">
      + Add note
    </button>
  `,
})
export class NotesEditor {
  readonly notes = model<string[]>([]);

  protected add() {
    this.notes.update((list) => [...list, '']);
  }

  protected update(index: number, text: string) {
    this.notes.update((list) => list.map((n, i) => (i === index ? text : n)));
  }

  protected remove(index: number) {
    this.notes.update((list) => list.filter((_, i) => i !== index));
  }
}
