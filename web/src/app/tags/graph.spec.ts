import { Tag } from './tag';
import { ancestorIds, descendantIds, outline, tagMatcher } from './graph';

const tag = (id: number, name: string, parentIds: number[] = []): Tag => ({
  id,
  name,
  parentIds,
  cardCount: 0,
  dueCount: 0,
});

//   Vehicles (1)        Made in Romania (4)
//       │                 │            │
//    Cars (2) ────────────┤        Parts (5)
//       │                 │
//    Dacia (3) ───────────┘
const TAGS = [
  tag(1, 'Vehicles'),
  tag(2, 'Cars', [1]),
  tag(3, 'Dacia', [2, 4]),
  tag(4, 'Made in Romania'),
  tag(5, 'Parts', [4]),
];

describe('tag graph', () => {
  it('a tag covers its children and grandchildren, through every parent', () => {
    expect([...descendantIds(TAGS, 1)].sort()).toEqual([1, 2, 3]);
    expect([...descendantIds(TAGS, 4)].sort()).toEqual([3, 4, 5]);
    expect([...ancestorIds(TAGS, 3)].sort()).toEqual([1, 2, 3, 4]);
  });

  it('matches all or any of the selected tags, ignoring case', () => {
    const all = tagMatcher(TAGS, ['cars', 'Made in Romania'], 'all');
    expect(all(['Dacia'])).toBe(true);
    expect(all(['Parts'])).toBe(false);
    const any = tagMatcher(TAGS, ['Cars', 'Made in Romania'], 'any');
    expect(any(['Parts'])).toBe(true);
    expect(any([])).toBe(false);
    expect(tagMatcher(TAGS, [], 'all')([])).toBe(true);
    expect(tagMatcher(TAGS, ['Unknown'], 'all')(['Dacia'])).toBe(false);
  });

  it('outlines the graph, listing a tag under each of its parents', () => {
    const rows = outline(TAGS).map((r) => `${'-'.repeat(r.depth)}${r.tag.name}`);
    expect(rows).toEqual(['Made in Romania', '-Dacia', '-Parts', 'Vehicles', '-Cars', '--Dacia']);
    expect(new Set(outline(TAGS).map((r) => r.path)).size).toBe(6);
  });

  it('outline survives a loop in bad data', () => {
    const rows = outline([tag(1, 'A', [2]), tag(2, 'B', [1])]);
    expect(rows.map((r) => r.tag.name)).toEqual(['A', 'B']);
  });
});
