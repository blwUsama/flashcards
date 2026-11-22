import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Player } from '../players/player';
import { PlayersService } from '../players/players.service';
import { PlayerSelection } from '../players/player-selection';
import { HeadToHead, PlayerStats, StatsService } from './stats.service';

@Component({
  selector: 'app-stats-page',
  imports: [FormsModule, RouterLink, DatePipe, DecimalPipe],
  templateUrl: './stats-page.html',
})
export class StatsPage {
  private readonly statsService = inject(StatsService);
  private readonly selection = inject(PlayerSelection);

  protected readonly players = signal<Player[]>([]);
  protected readonly playerId = signal<number | null>(null);
  protected readonly opponentId = signal<number | null>(null);
  protected readonly stats = signal<PlayerStats | null>(null);
  protected readonly h2h = signal<HeadToHead | null>(null);

  /** Tallest bar in the last-7-days chart (at least 1 to avoid dividing by zero). */
  protected readonly maxDay = computed(() =>
    Math.max(1, ...(this.stats()?.last7Days.map((d) => d.answered) ?? [])),
  );

  constructor() {
    inject(PlayersService)
      .list()
      .subscribe((players) => {
        this.players.set(players);
        const [a, b] = this.selection.playerIds().filter((id) => players.some((p) => p.id === id));
        const first = a ?? players[0]?.id ?? null;
        const second = b ?? players.find((p) => p.id !== first)?.id ?? null;
        this.opponentId.set(second);
        this.choose(first);
      });
  }

  protected name(id: number | null) {
    return this.players().find((p) => p.id === id)?.name ?? '?';
  }

  protected choose(id: number | null) {
    this.playerId.set(id);
    this.stats.set(null);
    if (id === null) return;
    this.statsService.player(id).subscribe((s) => this.stats.set(s));
    if (this.opponentId() === id)
      this.opponentId.set(this.players().find((p) => p.id !== id)?.id ?? null);
    this.loadHeadToHead();
  }

  protected chooseOpponent(id: number | null) {
    this.opponentId.set(id);
    this.loadHeadToHead();
  }

  private loadHeadToHead() {
    const a = this.playerId();
    const b = this.opponentId();
    this.h2h.set(null);
    if (a !== null && b !== null && a !== b)
      this.statsService.headToHead(a, b).subscribe((h) => this.h2h.set(h));
  }

  protected percent(correct: number, answered: number) {
    return answered ? Math.round((100 * correct) / answered) : 0;
  }
}
