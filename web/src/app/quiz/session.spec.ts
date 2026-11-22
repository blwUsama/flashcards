import { makeCard } from '../cards/testing';
import { balance, groupOf, interleave, pickDue } from './session';

const deck = (n: number, count: number, startId: number, dueDate = '2026-11-22T00:00:00Z') =>
  Array.from({ length: count }, (_, i) =>
    makeCard({ id: startId + i, tags: [`T${n}`], dueDate }),
  );

describe('session helpers', () => {
  it('pickDue: most overdue day first, then random within the day', () => {
    const old = deck(1, 3, 1, '2026-11-20T10:00:00Z');
    const today = [
      ...deck(2, 10, 100, '2026-11-22T00:33:00Z'),
      ...deck(3, 10, 200, '2026-11-22T00:53:00Z'),
    ];
    const picked = pickDue([...today, ...old], 8);
    expect(picked.slice(0, 3).map(groupOf)).toEqual(['t1', 't1', 't1']);
    // Over many runs both of today's decks show up in the remaining 5 slots (not one whole deck in a block).
    const seen = new Set<string | null>();
    for (let i = 0; i < 50; i++)
      pickDue([...today, ...old], 8)
        .slice(3)
        .forEach((c) => seen.add(groupOf(c)));
    expect(seen).toEqual(new Set(['t2', 't3']));
  });

  it('pickDue: null size means all cards', () => {
    expect(pickDue(deck(1, 5, 1), null).length).toBe(5);
  });

  it('interleave: same cards, and no deck twice in a row when avoidable (also at the end)', () => {
    // These decks used to end with two of a kind about once in 200 sessions.
    const cards = [...deck(1, 6, 1), ...deck(2, 5, 100), ...deck(3, 4, 200)];
    for (let run = 0; run < 2000; run++) {
      const mixed = interleave(cards);
      expect(mixed.map((c) => c.id).sort((a, b) => a - b)).toEqual(
        cards.map((c) => c.id).sort((a, b) => a - b),
      );
      for (let i = 1; i < mixed.length; i++)
        expect(groupOf(mixed[i])).not.toBe(groupOf(mixed[i - 1]));
    }
  });

  it('interleave: small decks show up early and throughout, not only at the end', () => {
    // Your real decks: 40 flags, 33 Windows storage, 30 FSLogix, 12 women, 10 people, 1 untagged.
    const cards = [
      ...deck(1, 40, 1),
      ...deck(2, 33, 100),
      ...deck(3, 30, 200),
      ...deck(4, 12, 300),
      ...deck(5, 10, 400),
    ];
    const firsts: number[] = [];
    for (let run = 0; run < 200; run++) {
      const mixed = interleave(cards);
      firsts.push(mixed.findIndex((c) => groupOf(c) === 't5')); // first "People" card
      // every quarter of the session has some people/women cards
      for (let q = 0; q < 4; q++) {
        const quarter = mixed.slice(q * 31, (q + 1) * 31);
        expect(quarter.some((c) => groupOf(c) === 't4' || groupOf(c) === 't5')).toBe(true);
      }
    }
    const average = firsts.reduce((a, b) => a + b, 0) / firsts.length;
    expect(average).toBeLessThan(15); // ~12.5 expected for 10 of 125 cards; was ~75 with the old greedy rule
  });

  it('balance: equal share per deck (main tag), even when decks differ in size', () => {
    const cards = [
      ...deck(1, 40, 1),
      ...deck(2, 33, 100),
      ...deck(3, 30, 200),
      ...deck(4, 12, 300),
      ...deck(5, 10, 400),
    ];
    const count = (picked: ReturnType<typeof balance>) =>
      [1, 2, 3, 4, 5].map((cat) => picked.filter((c) => groupOf(c) === `t${cat}`).length);
    expect(count(balance(cards, 10))).toEqual([2, 2, 2, 2, 2]);
    expect(count(balance(cards, 12)).sort()).toEqual([2, 2, 2, 3, 3]); // shares differ by at most one
  });

  it('balance: a small deck runs out and the others fill the gap', () => {
    const cards = [...deck(1, 20, 1), ...deck(2, 1, 100)];
    const picked = balance(cards, 6);
    expect(picked.length).toBe(6);
    expect(picked.filter((c) => groupOf(c) === 't2').length).toBe(1);
  });

  it("balance: keeps each deck's order (most overdue first in study mode)", () => {
    const cat1 = deck(1, 5, 1);
    const picked = balance([...cat1, ...deck(2, 5, 100)], 4);
    expect(picked.filter((c) => groupOf(c) === 't1').map((c) => c.id)).toEqual([1, 2]);
  });

  it('balance: null size takes every card', () => {
    expect(balance([...deck(1, 3, 1), ...deck(2, 2, 100)], null).length).toBe(5);
  });

  it('groupOf: the main tag, ignoring case; untagged cards share one group', () => {
    expect(groupOf(makeCard({ id: 1, tags: ['Flags', 'Europe'] }))).toBe('flags');
    expect(groupOf(makeCard({ id: 2, tags: ['flags'] }))).toBe('flags');
    expect(groupOf(makeCard({ id: 3 }))).toBeNull();
  });
});
