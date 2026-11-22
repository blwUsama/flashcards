import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Player } from './player';
import { PlayersService } from './players.service';
import { PlayerSelection } from './player-selection';

@Component({
  selector: 'app-players-page',
  imports: [FormsModule],
  templateUrl: './players-page.html',
})
export class PlayersPage {
  private readonly playersService = inject(PlayersService);
  private readonly selection = inject(PlayerSelection);

  protected readonly players = signal<Player[]>([]);
  protected readonly name = signal('');
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.playersService.list().subscribe((players) => this.players.set(players));
  }

  protected add() {
    const name = this.name().trim();
    if (!name) return;
    this.error.set(null);
    this.playersService.create(name).subscribe({
      next: (player) => {
        this.players.update((list) =>
          [...list, player].sort((a, b) => a.name.localeCompare(b.name)),
        );
        this.name.set('');
      },
      error: (err: HttpErrorResponse) =>
        this.error.set(err.error?.errors?.name?.[0] ?? 'Could not add the player.'),
    });
  }

  protected remove(player: Player) {
    if (!confirm(`Delete ${player.name} and all their answers?`)) return;
    this.playersService.remove(player.id).subscribe(() => {
      this.players.update((list) => list.filter((p) => p.id !== player.id));
      this.selection.set(this.selection.playerIds().filter((id) => id !== player.id));
    });
  }
}
