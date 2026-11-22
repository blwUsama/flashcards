import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'flashcards.playerIds';

/**
 * Who is playing: up to 2 player ids, remembered in this browser.
 * Empty = guest (answers aren't recorded).
 */
@Injectable({ providedIn: 'root' })
export class PlayerSelection {
  readonly playerIds = signal<number[]>(load());

  set(ids: number[]) {
    const unique = [...new Set(ids)].slice(0, 2);
    this.playerIds.set(unique);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(unique));
    } catch {
      // storage unavailable (private mode etc.): selection just isn't remembered
    }
  }
}

function load(): number[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((n) => Number.isInteger(n)).slice(0, 2) : [];
  } catch {
    return [];
  }
}
