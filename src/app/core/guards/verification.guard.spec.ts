import { TestBed } from '@angular/core/testing';
import { type ActivatedRouteSnapshot, type RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';

import { AuthService } from '../services/auth.service';

import { verificationGuard } from './verification.guard';

describe('verificationGuard', () => {
  const mockRoute = {} as ActivatedRouteSnapshot;
  const mockState = { url: '/tabs/post-ride' } as RouterStateSnapshot;

  function configureWithAuth(authState: { user: unknown; profile: unknown }): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            waitForAuthState: async () => authState,
          },
        },
      ],
    });
  }

  it('should redirect incomplete profiles to /auth?step=profile', async () => {
    configureWithAuth({
      user: { uid: 'u1' },
      profile: { uid: 'u1', isProfileComplete: false, verificationStatus: 'unverified' },
    });

    const result = await TestBed.runInInjectionContext(() => verificationGuard(mockRoute, mockState));
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toContain('/auth?step=profile');
  });

  it('should redirect unverified users to /verification', async () => {
    configureWithAuth({
      user: { uid: 'u1' },
      profile: { uid: 'u1', isProfileComplete: true, verificationStatus: 'pending' },
    });

    const result = await TestBed.runInInjectionContext(() => verificationGuard(mockRoute, mockState));
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toContain('/verification');
  });

  it('should allow verified users', async () => {
    configureWithAuth({
      user: { uid: 'u1' },
      profile: { uid: 'u1', isProfileComplete: true, verificationStatus: 'verified' },
    });

    const result = await TestBed.runInInjectionContext(() => verificationGuard(mockRoute, mockState));
    expect(result).toBe(true);
  });
});
