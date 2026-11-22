import { makeCard } from '../cards/testing';
import { balance, interleave, pickDue } from './session';

const deck = (category: number, count: number, startId: number, dueDate = '2026-11-22T00:00:00Z') =>
  Array.from({ length: count }, (_, i) =>
    makeCard({ id: startId + i, categoryId: category, dueDate }),
  );

describe('session helpers', () => {
  it('pickDue: most overdue day first, then random within the day', () => {
    const old = deck(1, 3, 1, '2026-11-20T10:00:00Z');
    const today = [
      ...deck(2, 10, 100, '2026-11-22T00:33:00Z'),
      ...deck(3, 10, 200, '2026-11-22T00:53:00Z'),
    ];
    const picked = pickDue([...today, ...old], 8);
    expect(picked.slice(0, 3).map((c) => c.categoryId)).toEqual([1, 1, 1]);
    // Over many runs both of today's decks show up in the remaining 5 slots (not one whole deck in a block).
    const seen = new Set<number | null>();
    for (let i = 0; i < 50; i++)
      pickDue([...today, ...old], 8)
        .slice(3)
        .forEach((c) => seen.add(c.categoryId));
    expect(seen).toEqual(new Set([2, 3]));
  });

  it('pickDue: null size means all cards', () => {
    expect(pickDue(deck(1, 5, 1), null).length).toBe(5);
  });

  it('interleave: same cards, and no category twice in a row when avoidable', () => {
    const cards = [...deck(1, 6, 1), ...deck(2, 5, 100), ...deck(3, 4, 200)];
    for (let run = 0; run < 30; run++) {
      const mixed = interleave(cards);
      expect(mixed.map((c) => c.id).sort((a, b) => a - b)).toEqual(
        cards.map((c) => c.id).sort((a, b) => a - b),
      );
      for (let i = 1; i < mixed.length; i++)
        expect(mixed[i].categoryId).not.toBe(mixed[i - 1].categoryId);
    }
  });

  it('interleave: a dominant category is spread out, back-to-back only at the end', () => {
    const mixed = interleave([...deck(1, 6, 1), ...deck(2, 2, 100)]);
    // 6 vs 2: the 2 cards of category 2 sit between category-1 cards, not bunched together.
    const positions = mixed.map((c, i) => (c.categoryId === 2 ? i : -1)).filter((i) => i >= 0);
    expect(positions[1] - positions[0]).toBeGreaterThan(1);
  });

  it('balance: equal share per category, even when decks differ in size', () => {
    const cards = [
      ...deck(1, 40, 1),
      ...deck(2, 33, 100),
      ...deck(3, 30, 200),
      ...deck(4, 12, 300),
      ...deck(5, 10, 400),
    ];
    const count = (picked: ReturnType<typeof balance>) =>
      [1, 2, 3, 4, 5].map((cat) => picked.filter((c) => c.categoryId === cat).length);
    expect(count(balance(cards, 10))).toEqual([2, 2, 2, 2, 2]);
    expect(count(balance(cards, 12)).sort()).toEqual([2, 2, 2, 3, 3]); // shares differ by at most one
  });

  it('balance: a small category runs out and the others fill the gap', () => {
    const cards = [...deck(1, 20, 1), ...deck(2, 1, 100)];
    const picked = balance(cards, 6);
    expect(picked.length).toBe(6);
    expect(picked.filter((c) => c.categoryId === 2).length).toBe(1);
  });

  it("balance: keeps each category's order (most overdue first in study mode)", () => {
    const cat1 = deck(1, 5, 1);
    const picked = balance([...cat1, ...deck(2, 5, 100)], 4);
    expect(picked.filter((c) => c.categoryId === 1).map((c) => c.id)).toEqual([1, 2]);
  });

  it('balance: null size takes every card', () => {
    expect(balance([...deck(1, 3, 1), ...deck(2, 2, 100)], null).length).toBe(5);
  });
});
