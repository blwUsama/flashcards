export interface GlossaryTerm {
  id: number;
  term: string;
  /** Other ways questions write it (e.g. "host pools", "AFD"). */
  aliases: string[];
  definition: string;
  infoUrl: string | null;
}

export interface GlossaryInput {
  term: string;
  aliases: string[];
  definition: string;
  infoUrl: string | null;
}

/** A piece of a question: plain text, or a glossary term (the text as the question writes it). */
export interface TextPart {
  text: string;
  term: GlossaryTerm | null;
}

/**
 * Splits text into plain parts and glossary terms. A term or alias matches as a whole word, ignoring case, also
 * with a plural "s" ("host pools"); the longest name wins where names overlap ("DS Shortpath" over "Shortpath").
 * Each term is marked once, where it first appears.
 */
export function markTerms(text: string, terms: GlossaryTerm[]): TextPart[] {
  const byName = new Map<string, GlossaryTerm>();
  for (const term of terms)
    for (const name of [term.term, ...(term.aliases ?? [])].map((n) => n.trim()))
      if (name && !byName.has(name.toLowerCase())) byName.set(name.toLowerCase(), term);
  if (!text || byName.size === 0) return [{ text, term: null }];

  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})s?(?![\\p{L}\\p{N}])`, 'giu');
  const parts: TextPart[] = [];
  const used = new Set<GlossaryTerm>();
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const found = match[0].toLowerCase();
    const term = byName.get(found) ?? byName.get(found.slice(0, -1));
    if (!term || used.has(term)) continue;
    used.add(term);
    if (match.index > last) parts.push({ text: text.slice(last, match.index), term: null });
    parts.push({ text: match[0], term });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), term: null });
  return parts;
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
