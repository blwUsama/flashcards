/**
 * Forgiving answer checking for typed answers.
 *
 * - case, accents, punctuation and a leading "the/a/an" are ignored
 * - small typos are allowed (more for longer answers)
 * - "Bucharest (București)" accepts "Bucharest", "București" or both; "A / B" accepts A or B
 * - numbers and Roman numerals must match exactly ("Elizabeth I" is not "Elizabeth II")
 */
export function isCorrect(guess: string, answer: string): boolean {
  const g = normalize(guess);
  if (!g) return false;
  return acceptedAnswers(answer).some((a) => matches(g, normalize(a)));
}

/** Lowercase, no accents, no punctuation, single spaces, no leading article; "30,000" → "30000". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // strip accents
    .toLowerCase()
    .replace(/(\d)[,.'](?=\d)/g, '$1') // thousands separators
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

/** All acceptable forms of an answer: "/"-separated options, with and without (parentheses). */
export function acceptedAnswers(answer: string): string[] {
  const forms = new Set<string>();
  for (const option of answer.split('/')) {
    const trimmed = option.trim();
    if (!trimmed) continue;
    forms.add(trimmed);
    const inParens = [...trimmed.matchAll(/\(([^)]*)\)/g)].map((m) => m[1].trim());
    if (inParens.length) {
      forms.add(trimmed.replace(/\([^)]*\)/g, ' ').trim());
      inParens.filter(Boolean).forEach((p) => forms.add(p));
    }
  }
  return [...forms];
}

const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii|xiii|xiv|xv|xvi)$/;

function numberTokens(normalized: string): string {
  return normalized
    .split(' ')
    .filter((t) => /^\d+$/.test(t) || ROMAN.test(t))
    .join(' ');
}

function matches(guess: string, answer: string): boolean {
  if (guess === answer) return true;
  if (numberTokens(guess) !== numberTokens(answer)) return false;
  const allowedTypos = answer.length <= 3 ? 0 : answer.length <= 6 ? 1 : 2;
  return levenshtein(guess, answer) <= allowedTypos;
}

/** Edit distance (insertions, deletions, substitutions). */
export function levenshtein(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[b.length];
}
