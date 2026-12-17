import { Routes } from '@angular/router';
import { Customers } from './app';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'customers' },
  { path: 'customers', component: Customers },
];
