import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';

export const routes: Routes = [
  { path: '', redirectTo: 'cards', pathMatch: 'full' },
  { path: 'cards', component: CardList },
];
