import { Category } from './category';
import { flattenTree, subtreeIds } from './tree';

const cat = (id: number, name: string, parentId: number | null = null): Category => ({
  id,
  name,
  parentId,
  cardCount: 0,
  dueCount: 0,
});

describe('flattenTree', () => {
  it('puts children right after their parent, A–Z, with depth', () => {
    const rows = flattenTree([
      cat(1, 'Vehicles'),
      cat(2, 'Cars', 1),
      cat(3, 'Dacia', 2),
      cat(4, 'Bikes', 1),
      cat(5, 'Birds'),
    ]);
    expect(rows.map((r) => `${'-'.repeat(r.depth)}${r.category.name}`)).toEqual([
      'Birds',
      'Vehicles',
      '-Bikes',
      '-Cars',
      '--Dacia',
    ]);
  });

  it('treats categories with a missing parent as top level', () => {
    const rows = flattenTree([cat(2, 'Orphan', 99)]);
    expect(rows).toEqual([{ category: cat(2, 'Orphan', 99), depth: 0 }]);
  });

  it('subtreeIds: a category plus everything below it', () => {
    const all = [cat(1, 'Vehicles'), cat(2, 'Cars', 1), cat(3, 'Dacia', 2), cat(4, 'Birds')];
    expect([...subtreeIds(all, 1)].sort()).toEqual([1, 2, 3]);
    expect([...subtreeIds(all, 2)].sort()).toEqual([2, 3]);
    expect([...subtreeIds(all, 4)]).toEqual([4]);
  });
});
