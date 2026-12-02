import type { Routes } from '@angular/router';

import { authGuard } from '../../core/guards/auth.guard';
import { verificationGuard } from '../../core/guards/verification.guard';

import { TabsPage } from './tabs.page';

export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    children: [
      {
        path: 'search-rides',
        loadComponent: () => import('../rides/search-rides/search-rides.page').then((m) => m.SearchRidesPage),
      },
      {
        path: 'post-ride',
        canActivate: [authGuard, verificationGuard],
        loadComponent: () => import('../rides/post-ride/post-ride.page').then((m) => m.PostRidePage),
      },
      {
        path: 'my-bookings',
        canActivate: [authGuard],
        loadComponent: () => import('../rides/my-bookings/my-bookings.page').then((m) => m.MyBookingsPage),
      },
      {
        path: 'verification',
        canActivate: [authGuard],
        loadComponent: () => import('../verification/verification.page').then((m) => m.VerificationPage),
      },
      {
        path: '',
        redirectTo: '/tabs/search-rides',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    redirectTo: '/tabs/search-rides',
    pathMatch: 'full',
  },
];
