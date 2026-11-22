import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';
import { Home } from './home/home';
import { Quiz } from './quiz/quiz';
import { PlayersPage } from './players/players-page';
import { StatsPage } from './stats/stats-page';
import { OnlinePage } from './online/online-page';
import { TagsPage } from './tags/tags-page';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'cards', component: CardList },
  { path: 'tags', component: TagsPage },
  { path: 'quiz', component: Quiz },
  { path: 'players', component: PlayersPage },
  { path: 'stats', component: StatsPage },
  { path: 'online', component: OnlinePage },
];
