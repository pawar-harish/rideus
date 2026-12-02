import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';

import { AuthService } from '../services/auth.service';

const PUBLIC_EXTERNAL_HOSTS = ['maps.googleapis.com', 'maps.gstatic.com'];

export const authTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  const isPublicGoogleRequest = PUBLIC_EXTERNAL_HOSTS.some((host) => req.url.includes(host));
  if (isPublicGoogleRequest || req.headers.has('Authorization')) {
    return next(req);
  }

  return from(authService.getIdToken()).pipe(
    switchMap((token) => {
      if (!token) {
        return next(req);
      }

      const authReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`,
        },
      });
      return next(authReq);
    }),
  );
};
