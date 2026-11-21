export interface Category {
  id: number;
  name: string;
  parentId: number | null;
  cardCount: number;
  dueCount: number;
}
