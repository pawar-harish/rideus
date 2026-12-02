import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../services/auth.service';

import { authTokenInterceptor } from './token.interceptor';

describe('authTokenInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            getIdToken: async () => 'test-firebase-jwt',
          },
        },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should attach Bearer token to app API requests', async () => {
    const promise = new Promise<void>((resolve) => {
      http.get('/api/rides').subscribe(() => resolve());
    });

    // Wait a microtask for from(getIdToken()) to emit
    await Promise.resolve();

    const req = httpMock.expectOne('/api/rides');
    expect(req.request.headers.get('Authorization')).toBe('Bearer test-firebase-jwt');
    req.flush({});
    await promise;
  });

  it('should skip attaching Authorization header to Google Maps API requests', () => {
    http.get('https://maps.googleapis.com/maps/api/geocode/json').subscribe();

    const req = httpMock.expectOne('https://maps.googleapis.com/maps/api/geocode/json');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });
});
