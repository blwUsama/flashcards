import { Routes } from '@angular/router';
import { CardList } from './cards/card-list';
import { Home } from './home/home';
import { Quiz } from './quiz/quiz';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'cards', component: CardList },
  { path: 'quiz', component: Quiz },
];
