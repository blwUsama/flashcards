import { Card } from '../cards/card';

/** Fisher–Yates shuffle; returns a new array. */
export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Picks due cards for a study session: the most overdue *day* first, but in random order within a day.
 * Cards imported together share one due time, so a plain "most overdue first" would serve whole decks in a block.
 */
export function pickDue(cards: Card[], size: number | null): Card[] {
  const byDay = new Map<string, Card[]>();
  for (const card of cards) {
    const day = (card.dueDate ?? '').slice(0, 10);
    byDay.set(day, [...(byDay.get(day) ?? []), card]);
  }
  const ordered = [...byDay.keys()].sort().flatMap((day) => shuffle(byDay.get(day)!));
  return size === null ? ordered : ordered.slice(0, size);
}

/**
 * Takes an equal share from every category (the category a card sits in, so a parent's own cards are a share
 * of their own). Takes cards round-robin in each category's order; shares differ by at most one, and when a
 * category runs out the others fill the gap. `size` null = every card.
 */
export function balance(cards: Card[], size: number | null): Card[] {
  const groups = new Map<number | null, Card[]>();
  for (const card of cards)
    groups.set(card.categoryId, [...(groups.get(card.categoryId) ?? []), card]);
  const queues = shuffle([...groups.values()]);
  const limit = size ?? cards.length;
  const picked: Card[] = [];
  for (let round = 0; picked.length < limit; round++) {
    const takers = queues.filter((q) => q.length > round);
    if (takers.length === 0) break;
    for (const q of takers) {
      if (picked.length === limit) break;
      picked.push(q[round]);
    }
  }
  return picked;
}

/**
 * Spreads every category evenly through the session: a category with n of the N cards gets n evenly spaced
 * slots (with random jitter), so a small category appears early and throughout — not only once the big ones
 * run low. Then a light pass swaps cards apart where the same category would come twice in a row.
 */
export function interleave(cards: Card[]): Card[] {
  const groups = new Map<number | null, Card[]>();
  for (const card of shuffle(cards))
    groups.set(card.categoryId, [...(groups.get(card.categoryId) ?? []), card]);
  const placed: { card: Card; key: number }[] = [];
  for (const list of groups.values()) {
    const n = list.length;
    list.forEach((card, i) => placed.push({ card, key: (i + Math.random()) / n }));
  }
  const ordered = placed.sort((a, b) => a.key - b.key).map((p) => p.card);
  return separateNeighbours(ordered);
}

/**
 * Where the same category would come twice in a row, pulls the nearest later card of another category
 * (also different from the card it lands before) into that spot. Anything left adjacent behind it is
 * handled as the pass moves on; only an unavoidable run (one category left) stays.
 */
function separateNeighbours(cards: Card[]): Card[] {
  const result = [...cards];
  for (let i = 1; i < result.length; i++) {
    const before = result[i - 1].categoryId;
    if (result[i].categoryId !== before) continue;
    const j = result.findIndex((c, k) => k > i && c.categoryId !== before && c.categoryId !== result[i].categoryId);
    if (j < 0) continue;
    const [moved] = result.splice(j, 1);
    result.splice(i, 0, moved);
  }
  return result;
}
