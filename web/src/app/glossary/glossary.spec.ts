import { GlossaryTerm, markTerms } from './glossary';

const term = (id: number, name: string, aliases: string[] = []): GlossaryTerm => ({
  id,
  term: name,
  aliases,
  definition: `about ${name}`,
  infoUrl: null,
});

/** The parts as text, with terms in [brackets]. */
const marked = (text: string, terms: GlossaryTerm[]) =>
  markTerms(text, terms)
    .map((p) => (p.term ? `[${p.text}]` : p.text))
    .join('');

describe('markTerms', () => {
  it('marks whole words only, ignoring case, keeping the text as written', () => {
    const terms = [term(1, 'Feed'), term(2, 'TCP')];
    expect(marked('Which FEED service uses tcp?', terms)).toBe('Which [FEED] service uses [tcp]?');
    expect(marked('Feedback over TCPs and xTCP', terms)).toBe('Feedback over [TCPs] and xTCP');
  });

  it('prefers the longest name and matches aliases and plurals', () => {
    const terms = [term(1, 'Shortpath'), term(2, 'DS Shortpath', ['RDP Shortpath']), term(3, 'Host pool')];
    expect(marked('Does RDP Shortpath need host pools?', terms)).toBe(
      'Does [RDP Shortpath] need [host pools]?',
    );
    expect(marked('Shortpath vs DS Shortpath', terms)).toBe('[Shortpath] vs [DS Shortpath]');
  });

  it('marks each term once, and handles names with symbols', () => {
    const terms = [term(1, 'STUN'), term(2, '.rdp file', ['.rdp files'])];
    expect(marked('STUN or STUN? Saved in .rdp files', terms)).toBe(
      '[STUN] or STUN? Saved in [.rdp files]',
    );
  });

  it('returns the text unchanged without terms', () => {
    expect(markTerms('Plain question', [])).toEqual([{ text: 'Plain question', term: null }]);
  });
});
