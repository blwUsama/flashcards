import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';
import { Quiz } from './quiz/quiz';

export const routes: Routes = [
  { path: '', redirectTo: 'cards', pathMatch: 'full' },
  { path: 'cards', component: CardList },
  { path: 'quiz', component: Quiz },
];
