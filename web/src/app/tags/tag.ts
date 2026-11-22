export interface Tag {
  id: number;
  name: string;
  /** Direct broader tags (a tag can have several, e.g. Dacia → Cars and Made in Romania). */
  parentIds: number[];
  /** Cards under this tag or any tag below it (each card once). */
  cardCount: number;
  dueCount: number;
}

/** How a tag selection matches: every selected tag, or at least one of them. */
export type TagMatch = 'all' | 'any';
