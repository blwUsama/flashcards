import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuizService } from '../quiz/quiz.service';
import { Category } from '../categories/category';
import { CategoriesService } from '../categories/categories.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
})
export class Home {
  private readonly quizService = inject(QuizService);

  protected readonly dueCount = signal<number | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly categories = signal<Category[]>([]);

  constructor() {
    inject(CategoriesService)
      .list()
      .subscribe((categories) => this.categories.set(categories.filter((c) => c.cardCount > 0)));

    this.quizService.due().subscribe({
      next: (due) => this.dueCount.set(due.length),
      error: () => this.loadFailed.set(true),
    });
  }
}
