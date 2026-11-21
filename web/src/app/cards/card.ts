export interface Card {
  id: number;
  question: string;
  answer: string;
  createdAt: string;
  // Spaced repetition state (managed by the API)
  repetitions: number;
  interval: number;
  ease: number;
  dueDate: string;
}

export interface CardInput {
  question: string;
  answer: string;
}
