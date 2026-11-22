import { Card } from './card';

/** Test helper: a Card with sensible defaults, override what the test cares about. */
export function makeCard(overrides: Partial<Card> & { id: number }): Card {
  return {
    question: `Q${overrides.id}`,
    answer: `A${overrides.id}`,
    imagePath: null,
    categoryId: null,
    tags: [],
    createdAt: '',
    repetitions: 0,
    interval: 0,
    ease: 2.5,
    dueDate: '',
    ...overrides,
  };
}
