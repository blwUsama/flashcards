import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';

export type Lang = 'en' | 'ro';
const STORAGE_KEY = 'flashcards.lang';

/** UI strings. Keys are short English phrases; {name}-style placeholders are filled from params. */
const RO: Record<string, string> = {
  Cards: 'Carduri',
  Quiz: 'Test',
  Practice: 'Exersare',
  Players: 'Jucători',
  Stats: 'Statistici',
  Online: 'Online',
  'cards due for review': 'carduri de repetat',
  'card due for review': 'card de repetat',
  'Study all': 'Studiază tot',
  Study: 'Studiază',
  'Practice all': 'Exersează tot',
  'Nothing due': 'Nimic de repetat',
  '{due} due · {cards} cards': '{due} de repetat · {cards} carduri',
  'All caught up.': 'Ești la zi.',
  'Add more cards': 'Adaugă carduri',
  'Loading…': 'Se încarcă…',
  'Could not load cards. Is the API running?': 'Nu s-au putut încărca cardurile. Rulează API-ul?',
  Tags: 'Etichete',
  'Tags (each includes the tags below it)': 'Etichete (fiecare include etichetele de sub ea)',
  'all of these tags': 'toate etichetele',
  'any of these tags': 'oricare dintre etichete',
  'includes the tags below it': 'include etichetele de sub ea',
  'Playing as': 'Joacă',
  'Guest (not recorded)': 'Invitat (neînregistrat)',
  vs: 'vs',
  'nobody (solo)': 'nimeni (solo)',
  'Add players': 'Adaugă jucători',
  '2-player games: use Practice': 'jocuri în 2: folosește Exersare',
  Question: 'Întrebare',
  Answer: 'Răspuns',
  'Type your answer': 'Scrie răspunsul',
  'Give up': 'Renunț',
  Guess: 'Ghicește',
  Simulate: 'Simulare',
  'All knowledge': 'Știe tot',
  'Random guesses': 'Răspunsuri la întâmplare',
  Fast: 'Rapid',
  Normal: 'Normal',
  Slow: 'Lent',
  Stop: 'Oprește',
  Run: 'Pornește',
  '(nothing is saved)': '(nu se salvează nimic)',
  'Simulation: cards per main tag': 'Simulare: carduri pe eticheta principală',
  'Every card, in order': 'Toate cardurile, în ordine',
  '✓ Right!': '✓ Corect!',
  '✗ Wrong': '✗ Greșit',
  '— you answered “{typed}”': '— ai răspuns „{typed}”',
  'I was right, count it': 'Am avut dreptate, numără-l',
  'More info ↗': 'Mai multe ↗',
  'How well did you remember it?': 'Cât de bine ți-ai amintit?',
  Forgot: 'Uitat',
  Hard: 'Greu',
  Good: 'Bine',
  Easy: 'Ușor',
  Next: 'Următorul',
  'Swipe or keys: → right · ← wrong · ↑ or Enter next':
    'Glisează sau taste: → corect · ← greșit · ↑ sau Enter următorul',
  'Keys: Enter guess · ↓ give up · ↑ answer box · Esc leave box':
    'Taste: Enter ghicește · ↓ renunț · ↑ caseta de răspuns · Esc ieși din casetă',
  'Card {n} of {total}': 'Cardul {n} din {total}',
  '{n} right so far': '{n} corecte până acum',
  "{name}'s turn": 'Rândul lui {name}',
  'their turn': 'e rândul lor',
  'Done!': 'Gata!',
  'You got {right} of {total} right.': 'Ai răspuns corect la {right} din {total}.',
  '🏆 {name} wins!': '🏆 {name} câștigă!',
  "It's a tie!": 'Egalitate!',
  '({n} cards each)': '({n} carduri fiecare)',
  'Retake these cards': 'Reia aceste carduri',
  'Practice again': 'Exersează din nou',
  'Study again': 'Studiază din nou',
  'All caught up!': 'Ești la zi!',
  'Nothing is due for review right now.': 'Nu ai nimic de repetat acum.',
  'Practice all cards anyway': 'Exersează oricum toate cardurile',
  'No cards here yet.': 'Încă nu sunt carduri aici.',
  'Add some cards': 'Adaugă carduri',
  All: 'Toate',
  'alternative answer': 'răspuns alternativ',
  'word order': 'altă ordine a cuvintelor',
  'small typo': 'mică greșeală de tastare',
  'Could not check your answer. Try again.': 'Nu s-a putut verifica răspunsul. Încearcă din nou.',
  Glossary: 'Glosar',
  Definition: 'Definiție',
  'Definition (counts as a hint)': 'Definiție (contează ca indiciu)',
  'Read more ↗': 'Citește mai mult ↗',
  'hint used': 'indiciu folosit',
};

const DICTIONARIES: Record<Lang, Record<string, string>> = { en: {}, ro: RO };

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(loadLang());

  setLang(lang: Lang) {
    this.lang.set(lang);
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // not remembered if storage is unavailable
    }
    document.documentElement.lang = lang;
  }

  /** Translates an English UI phrase; unknown phrases fall back to English. */
  t(key: string, params: Record<string, string | number> = {}): string {
    const text = DICTIONARIES[this.lang()][key] ?? key;
    return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? `{${name}}`));
  }
}

/** {{ 'Give up' | t }} or {{ 'Card {n} of {total}' | t: { n: 1, total: 10 } }} */
@Pipe({ name: 't', pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18n);

  transform(key: string, params?: Record<string, string | number>): string {
    return this.i18n.t(key, params);
  }
}

function loadLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'ro' ? 'ro' : 'en';
  } catch {
    return 'en';
  }
}
