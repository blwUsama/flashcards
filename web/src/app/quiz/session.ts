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
 * Which group a card counts in when mixing a session: its main (first) tag, ignoring case. Untagged cards form
 * one group. So every deck gets its share whatever tags are selected (e.g. "Geography" over Flags + Capitals).
 */
export function groupOf(card: Card): string | null {
  return card.tags?.[0]?.toLowerCase() ?? null;
}

/**
 * Takes an equal share from every group (see groupOf). Takes cards round-robin in each group's order; shares
 * differ by at most one, and when a group runs out the others fill the gap. `size` null = every card.
 */
export function balance(cards: Card[], size: number | null): Card[] {
  const groups = new Map<string | null, Card[]>();
  for (const card of cards) groups.set(groupOf(card), [...(groups.get(groupOf(card)) ?? []), card]);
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
 * Spreads every group evenly through the session: a group with n of the N cards gets n evenly spaced
 * slots (with random jitter), so a small deck appears early and throughout — not only once the big ones
 * run low. Then a light pass swaps cards apart where the same group would come twice in a row.
 */
export function interleave(cards: Card[]): Card[] {
  const groups = new Map<string | null, Card[]>();
  for (const card of shuffle(cards)) groups.set(groupOf(card), [...(groups.get(groupOf(card)) ?? []), card]);
  const placed: { card: Card; key: number }[] = [];
  for (const list of groups.values()) {
    const n = list.length;
    list.forEach((card, i) => placed.push({ card, key: (i + Math.random()) / n }));
  }
  const ordered = placed.sort((a, b) => a.key - b.key).map((p) => p.card);
  return separateNeighbours(ordered);
}

/**
 * Where the same group would come twice in a row, pulls the nearest later card of another group into that
 * spot. When nothing later fits (the rest is all this group, e.g. at the end of a session), moves this card back
 * into an earlier gap between two other groups instead. Only an unavoidable run stays.
 */
function separateNeighbours(cards: Card[]): Card[] {
  const result = [...cards];
  for (let i = 1; i < result.length; i++) {
    const current = groupOf(result[i]);
    if (current !== groupOf(result[i - 1])) continue;
    const later = result.findIndex((c, k) => k > i && groupOf(c) !== current);
    if (later >= 0) {
      const [moved] = result.splice(later, 1);
      result.splice(i, 0, moved);
      continue;
    }
    const gap = result.findIndex(
      (c, k) => k < i && groupOf(c) !== current && (k === 0 || groupOf(result[k - 1]) !== current),
    );
    if (gap < 0) continue;
    const [moved] = result.splice(i, 1);
    result.splice(gap, 0, moved); // the pair now at (i, i + 1) is checked next
  }
  return result;
}
