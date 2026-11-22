import { makeCard } from '../cards/testing';
import { interleave, pickDue } from './session';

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
});
