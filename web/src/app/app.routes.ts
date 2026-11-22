import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';
import { Home } from './home/home';
import { Quiz } from './quiz/quiz';
import { PlayersPage } from './players/players-page';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'cards', component: CardList },
  { path: 'quiz', component: Quiz },
  { path: 'players', component: PlayersPage },
];
