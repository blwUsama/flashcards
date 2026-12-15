import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { GlossaryInput, GlossaryTerm } from './glossary';
import { GlossaryService } from './glossary.service';
import { TranslatePipe } from '../i18n/i18n';

/** Add, edit and delete the short definitions the quiz shows for terms in questions. */
@Component({
  selector: 'app-glossary-page',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './glossary-page.html',
})
export class GlossaryPage {
  private readonly glossary = inject(GlossaryService);

  protected readonly terms = signal<GlossaryTerm[]>([]);
  protected readonly loadFailed = signal(false);
  protected readonly search = signal('');
  protected readonly shown = computed(() => {
    const q = this.search().trim().toLowerCase();
    return q
      ? this.terms().filter((t) =>
          [t.term, ...t.aliases, t.definition].some((s) => s.toLowerCase().includes(q)),
        )
      : this.terms();
  });

  /** The form: a new entry (editingId null) or the one being edited. */
  protected readonly editingId = signal<number | null>(null);
  protected readonly term = signal('');
  protected readonly aliases = signal('');
  protected readonly definition = signal('');
  protected readonly infoUrl = signal('');
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.glossary.list().subscribe({
      next: (terms) => this.terms.set(terms),
      error: () => this.loadFailed.set(true),
    });
  }

  protected edit(term: GlossaryTerm) {
    this.editingId.set(term.id);
    this.term.set(term.term);
    this.aliases.set(term.aliases.join(', '));
    this.definition.set(term.definition);
    this.infoUrl.set(term.infoUrl ?? '');
    this.error.set(null);
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  }

  protected clear() {
    this.editingId.set(null);
    this.term.set('');
    this.aliases.set('');
    this.definition.set('');
    this.infoUrl.set('');
    this.error.set(null);
  }

  protected save() {
    const input: GlossaryInput = {
      term: this.term().trim(),
      aliases: this.aliases()
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      definition: this.definition().trim(),
      infoUrl: this.infoUrl().trim() || null,
    };
    if (!input.term || !input.definition) return;
    const id = this.editingId();
    this.error.set(null);
    (id === null ? this.glossary.create(input) : this.glossary.update(id, input)).subscribe({
      next: (saved) => {
        this.terms.update((list) =>
          [...list.filter((t) => t.id !== saved.id), saved].sort((a, b) =>
            a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }),
          ),
        );
        this.clear();
      },
      error: (err: HttpErrorResponse) => {
        const errors = err.error?.errors ?? {};
        this.error.set(
          (Object.values(errors)[0] as string[] | undefined)?.[0] ?? 'Could not save the term.',
        );
      },
    });
  }

  protected remove(term: GlossaryTerm) {
    if (!confirm(`Delete "${term.term}" from the glossary?`)) return;
    this.glossary.remove(term.id).subscribe(() => {
      this.terms.update((list) => list.filter((t) => t.id !== term.id));
      if (this.editingId() === term.id) this.clear();
    });
  }
}
