import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../i18n/i18n';
import { QuizService } from '../quiz/quiz.service';
import { CategoriesService } from '../categories/categories.service';
import { TreeRow, flattenTree } from '../categories/tree';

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

  constructor() {
    inject(CategoriesService)
      .list()
      .subscribe((categories) =>
        this.categories.set(flattenTree(categories.filter((c) => c.cardCount > 0))),
      );

    this.quizService.due().subscribe({
      next: (due) => this.dueCount.set(due.length),
      error: () => this.loadFailed.set(true),
    });
  }

  protected hasChildren(id: number) {
    return this.categories().some((row) => row.category.parentId === id);
  }
}
