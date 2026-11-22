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
 * Spreads categories through a session: at each step take a card from the category with the most cards left,
 * skipping the previous card's category when another one is available. Same cards, better mix.
 */
export function interleave(cards: Card[]): Card[] {
  const groups = new Map<number | null, Card[]>();
  for (const card of shuffle(cards))
    groups.set(card.categoryId, [...(groups.get(card.categoryId) ?? []), card]);
  const result: Card[] = [];
  let last: number | null | undefined = undefined;
  while (result.length < cards.length) {
    const candidates = [...groups.entries()].filter(([, list]) => list.length > 0);
    // Most cards left first; random tie-break so equal decks alternate unpredictably.
    candidates.sort((a, b) => b[1].length - a[1].length || Math.random() - 0.5);
    const [key, list] = candidates.find(([k]) => k !== last) ?? candidates[0];
    result.push(list.pop()!);
    last = key;
  }
  return result;
}
