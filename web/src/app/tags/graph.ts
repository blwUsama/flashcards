import { Tag, TagMatch } from './tag';

/** Same rules as the API's TagGraph: a tag covers itself and every tag below it, through any parent. */
export function descendantIds(tags: Tag[], rootId: number): Set<number> {
  const result = new Set([rootId]);
  const queue = [rootId];
  while (queue.length) {
    const parent = queue.shift()!;
    for (const t of tags) {
      if (t.parentIds.includes(parent) && !result.has(t.id)) {
        result.add(t.id);
        queue.push(t.id);
      }
    }
  }
  return result;
}

/** The tag itself plus every tag above it (parents, grandparents, …). */
export function ancestorIds(tags: Tag[], id: number): Set<number> {
  const byId = new Map(tags.map((t) => [t.id, t]));
  const result = new Set([id]);
  const queue = [id];
  while (queue.length) {
    for (const parent of byId.get(queue.shift()!)?.parentIds ?? []) {
      if (!result.has(parent)) {
        result.add(parent);
        queue.push(parent);
      }
    }
  }
  return result;
}

/**
 * A matcher for a card's tag names: every selected tag (all) or at least one (any), each including the tags
 * below it. Names compare ignoring case. No selection lets every card through; an unknown tag has no cards.
 */
export function tagMatcher(tags: Tag[], selected: string[], match: TagMatch): (cardTags: string[]) => boolean {
  if (!selected.length) return () => true;
  const idByName = new Map(tags.map((t) => [t.name.toLowerCase(), t.id]));
  const sets = selected.map((name) => {
    const id = idByName.get(name.toLowerCase());
    return id === undefined ? new Set<number>() : descendantIds(tags, id);
  });
  return (cardTags) => {
    const own = cardTags.map((n) => idByName.get(n.toLowerCase())).filter((id) => id !== undefined);
    const under = (set: Set<number>) => own.some((id) => set.has(id));
    return match === 'any' ? sets.some(under) : sets.every(under);
  };
}

export interface OutlineRow {
  tag: Tag;
  /** 0 = top level, 1 = child, 2 = grandchild, … */
  depth: number;
  /** Ids from the top down to this tag, e.g. "1/2/3" — unique per row (a tag with two parents has two rows). */
  path: string;
}

/**
 * The tag graph as an indented outline: top-level tags A–Z, each followed by its children (A–Z), and so on.
 * A tag with several parents is listed under each of them. Tags whose parents are all missing count as top level.
 */
export function outline(tags: Tag[]): OutlineRow[] {
  const ids = new Set(tags.map((t) => t.id));
  const byName = (a: Tag, b: Tag) => a.name.localeCompare(b.name);
  const rows: OutlineRow[] = [];
  const seen = new Set<number>();
  const visit = (tag: Tag, depth: number, above: number[]) => {
    if (above.includes(tag.id)) return; // a loop in bad data
    seen.add(tag.id);
    const path = [...above, tag.id];
    rows.push({ tag, depth, path: path.join('/') });
    tags
      .filter((t) => t.parentIds.includes(tag.id))
      .sort(byName)
      .forEach((child) => visit(child, depth + 1, path));
  };
  tags
    .filter((t) => !t.parentIds.some((p) => ids.has(p)))
    .sort(byName)
    .forEach((root) => visit(root, 0, []));
  // Tags only reachable through a loop never get visited from a root; list them at the top level.
  tags
    .filter((t) => !seen.has(t.id))
    .sort(byName)
    .forEach((t) => !seen.has(t.id) && visit(t, 0, []));
  return rows;
}
