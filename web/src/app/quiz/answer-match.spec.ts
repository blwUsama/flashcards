import { acceptedAnswers, isCorrect, levenshtein, normalize } from './answer-match';

describe('answer matching', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(isCorrect('  albert   EINSTEIN ', 'Albert Einstein')).toBe(true);
    expect(isCorrect('Bucuresti', 'București')).toBe(true);
    expect(isCorrect('frida-kahlo!', 'Frida Kahlo')).toBe(true);
  });

  it('ignores a leading article', () => {
    expect(isCorrect('European robin', 'The European robin')).toBe(true);
  });

  it('accepts small typos, more for longer answers', () => {
    expect(isCorrect('Albert Einstien', 'Albert Einstein')).toBe(true); // 2 edits, long answer
    expect(isCorrect('Lgan', 'Logan')).toBe(true); // 1 edit, short answer
    expect(isCorrect('Lg', 'Logan')).toBe(false);
    expect(isCorrect('ReF', 'ReFS')).toBe(true); // 1 edit allowed at length 4
    expect(isCorrect('NFS', 'ReFS')).toBe(false);
    expect(isCorrect('VHX', 'VHD')).toBe(false); // ≤3 letters: must be exact
  });

  it('accepts any "/" option and text with or without the (parentheses)', () => {
    expect(acceptedAnswers('Bucharest (București)')).toEqual([
      'Bucharest (București)',
      'Bucharest',
      'București',
    ]);
    expect(isCorrect('Bucharest', 'Bucharest (București)')).toBe(true);
    expect(isCorrect('bucuresti', 'Bucharest (București)')).toBe(true);
    expect(isCorrect('VHDX', 'VHD / VHDX')).toBe(true);
  });

  it('requires numbers and Roman numerals to match exactly', () => {
    expect(isCorrect('Queen Elizabeth I', 'Queen Elizabeth II')).toBe(false);
    expect(isCorrect('queen elizabeth ii', 'Queen Elizabeth II')).toBe(true);
    expect(isCorrect('3000', '30000')).toBe(false);
    expect(isCorrect('30,000', '30000')).toBe(true);
    expect(isCorrect('2 TB', '2 TB')).toBe(true);
    expect(isCorrect('4 TB', '2 TB')).toBe(false);
  });

  it('treats an empty guess as wrong', () => {
    expect(isCorrect('', 'Logan')).toBe(false);
    expect(isCorrect('   ', 'Logan')).toBe(false);
  });

  it('handles paths and settings names', () => {
    expect(isCorrect('programdata fslogix logs', '%ProgramData%\\FSLogix\\Logs')).toBe(true);
    expect(isCorrect('vhdlocations', 'VHDLocations')).toBe(true);
  });

  it('helpers', () => {
    expect(normalize('The Dacia Logan, 2004!')).toBe('dacia logan 2004');
    expect(levenshtein('kitten', 'sitting')).toBe(3);
  });
});
