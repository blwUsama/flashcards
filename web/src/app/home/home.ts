import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { QuizService } from '../quiz/quiz.service';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
})
export class Home {
  private readonly quizService = inject(QuizService);

  protected readonly dueCount = signal<number | null>(null);
  protected readonly loadFailed = signal(false);

  constructor() {
    this.quizService.due().subscribe({
      next: (due) => this.dueCount.set(due.length),
      error: () => this.loadFailed.set(true),
    });
  }
}
