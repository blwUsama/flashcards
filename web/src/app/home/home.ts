import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../i18n/i18n';
import { QuizService } from '../quiz/quiz.service';
import { CategoriesService } from '../categories/categories.service';
import { TreeRow, flattenTree } from '../categories/tree';
import { TagsService } from '../tags/tags.service';
import { OutlineRow, outline } from '../tags/graph';

@Component({
  selector: 'app-home',
  imports: [RouterLink, TranslatePipe],
  templateUrl: './home.html',
})
export class Home {
  private readonly quizService = inject(QuizService);

  protected readonly dueCount = signal<number | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly categories = signal<TreeRow[]>([]);
  /** Tags with cards, as an outline: a tag with several parents is listed under each. */
  protected readonly tags = signal<OutlineRow[]>([]);

  constructor() {
    inject(CategoriesService)
      .list()
      .subscribe((categories) =>
        this.categories.set(flattenTree(categories.filter((c) => c.cardCount > 0))),
      );

    inject(TagsService)
      .list()
      .subscribe({
        next: (tags) => this.tags.set(outline(tags.filter((t) => t.cardCount > 0))),
        error: () => {},
      });

    this.quizService.due().subscribe({
      next: (due) => this.dueCount.set(due.length),
      error: () => this.loadFailed.set(true),
    });
  }

  protected hasChildTags(id: number) {
    return this.tags().some((row) => row.tag.parentIds.includes(id));
  }

  protected hasChildren(id: number) {
    return this.categories().some((row) => row.category.parentId === id);
  }
}
