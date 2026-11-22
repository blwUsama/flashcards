import { Category } from './category';

export interface TreeRow {
  category: Category;
  /** 0 = top level, 1 = child, 2 = grandchild, … */
  depth: number;
}

/**
 * Orders categories as a tree: each parent is followed by its children (A–Z), indented by depth.
 * Categories whose parent is missing are treated as top level.
 */
export function flattenTree(categories: Category[]): TreeRow[] {
  const ids = new Set(categories.map((c) => c.id));
  const byName = (a: Category, b: Category) => a.name.localeCompare(b.name);
  const children = (parentId: number | null) =>
    categories
      .filter((c) => (c.parentId !== null && ids.has(c.parentId) ? c.parentId : null) === parentId)
      .sort(byName);

  const rows: TreeRow[] = [];
  const seen = new Set<number>();
  const visit = (category: Category, depth: number) => {
    if (seen.has(category.id)) return; // guards against cycles in bad data
    seen.add(category.id);
    rows.push({ category, depth });
    children(category.id).forEach((child) => visit(child, depth + 1));
  };
  children(null).forEach((root) => visit(root, 0));
  return rows;
}

/** The category itself plus every category below it (children, grandchildren, …). */
export function subtreeIds(categories: Category[], rootId: number): Set<number> {
  const result = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const parent = queue.shift()!;
    for (const c of categories) {
      if (c.parentId === parent && !result.has(c.id)) {
        result.add(c.id);
        queue.push(c.id);
      }
    }
  }
  return result;
}
