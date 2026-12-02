import type { Routes } from '@angular/router';

import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth.page').then((m) => m.AuthPage),
  },
  {
    path: 'verification',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/verification/verification.page').then((m) => m.VerificationPage),
  },
  {
    path: 'rides/:id',
    loadComponent: () => import('./pages/rides/ride-detail/ride-detail.page').then((m) => m.RideDetailPage),
  },
  {
    path: 'rides',
    redirectTo: '/tabs/search-rides',
    pathMatch: 'full',
  },
  {
    path: '',
    loadChildren: () => import('./pages/tabs/tabs.routes').then((m) => m.routes),
  },
  {
    path: '**',
    redirectTo: '/tabs/search-rides',
  },
];
