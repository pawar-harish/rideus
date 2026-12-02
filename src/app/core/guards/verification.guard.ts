import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { AuthService } from '../services/auth.service';

export const verificationGuard: CanActivateFn = async (_route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const { user, profile } = await authService.waitForAuthState();

  if (!user) {
    return router.createUrlTree(['/auth'], {
      queryParams: { returnUrl: state.url },
    });
  }

  if (!profile?.isProfileComplete) {
    return router.createUrlTree(['/auth'], {
      queryParams: { step: 'profile', returnUrl: state.url },
    });
  }

  if (profile.verificationStatus !== 'verified') {
    return router.createUrlTree(['/verification'], {
      queryParams: { returnUrl: state.url, reason: 'verification_required' },
    });
  }

  return true;
};
