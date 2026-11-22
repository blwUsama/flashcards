import { TestBed } from '@angular/core/testing';
import { I18n } from './i18n';

describe('I18n', () => {
  afterEach(() => localStorage.clear());

  it('translates to Romanian with placeholders and falls back to English', () => {
    const i18n = TestBed.inject(I18n);
    expect(i18n.t('Show answer')).toBe('Show answer');
    i18n.setLang('ro');
    expect(i18n.t('Show answer')).toBe('Arată răspunsul');
    expect(i18n.t('Card {n} of {total}', { n: 2, total: 10 })).toBe('Cardul 2 din 10');
    expect(i18n.t('Some untranslated phrase')).toBe('Some untranslated phrase');
    expect(localStorage.getItem('flashcards.lang')).toBe('ro');
  });
});
