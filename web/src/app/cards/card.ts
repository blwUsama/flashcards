export interface Card {
  id: number;
  question: string;
  answer: string;
  createdAt: string;
}

export interface CardInput {
  question: string;
  answer: string;
}
