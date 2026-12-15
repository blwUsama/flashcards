import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';
import { Home } from './home/home';
import { Quiz } from './quiz/quiz';
import { PlayersPage } from './players/players-page';
import { StatsPage } from './stats/stats-page';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'cards', component: CardList },
  // Loaded on demand: only needed when managing tags, keeps the first load small.
  { path: 'tags', loadComponent: () => import('./tags/tags-page').then((m) => m.TagsPage) },
  { path: 'quiz', component: Quiz },
  // Loaded on demand: only needed when editing definitions.
  {
    path: 'glossary',
    loadComponent: () => import('./glossary/glossary-page').then((m) => m.GlossaryPage),
  },
  { path: 'players', component: PlayersPage },
  { path: 'stats', component: StatsPage },
  // Loaded on demand: brings the SignalR client, only needed for online matches.
  { path: 'online', loadComponent: () => import('./online/online-page').then((m) => m.OnlinePage) },
];
