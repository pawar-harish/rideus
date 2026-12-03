import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { DEMO_OTP_CODE, SAMPLE_LOCATIONS } from '../data/sample-data';

import { AuthService } from './auth.service';
import { RideService } from './ride.service';

describe('RideService (Sample Data Flow)', () => {
  let authService: AuthService;
  let rideService: RideService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    authService = TestBed.inject(AuthService);
    rideService = TestBed.inject(RideService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should expose seeded sample rides and filter by destination query', async () => {
    const allRides = await firstValueFrom(rideService.searchRides());
    expect(allRides.length).toBeGreaterThanOrEqual(5);

    const sanJoseRides = await firstValueFrom(rideService.searchRides({ destinationQuery: 'San Jose' }));
    expect(sanJoseRides.length).toBeGreaterThanOrEqual(1);
    expect(sanJoseRides.every((r) => r.destination.shortName === 'San Jose')).toBe(true);
  });

  it('should allow a verified user to post a ride and book another driver ride', async () => {
    await authService.sendOtp('+14155550101', 'recaptcha-container');
    await authService.verifyOtp(DEMO_OTP_CODE);

    const sf = SAMPLE_LOCATIONS[0];
    const oak = SAMPLE_LOCATIONS[2];

    const createdId = await rideService.createRide({
      origin: sf,
      destination: oak,
      departureTime: new Date(Date.now() + 5 * 60 * 60 * 1000),
      seatsTotal: 3,
      pricePerSeat: 15,
      routePolyline: 'w{~eF~xuiV_g}@o|s@',
      distanceMeters: 20000,
      distanceText: '20.0 km',
      durationSeconds: 1500,
      durationText: '25 min',
      preferences: {
        instantBooking: true,
        luggageAllowed: true,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: false,
      },
    });

    const createdRide = await firstValueFrom(rideService.getRideById(createdId));
    expect(createdRide?.origin.shortName).toBe('San Francisco');
    expect(createdRide?.seatsAvailable).toBe(3);

    // Prevent booking own posted ride
    await expect(rideService.bookRide({ rideId: createdId, seatsBooked: 1 })).rejects.toThrow(
      /cannot book seats on your own ride/i,
    );

    // Book another driver's sample ride (ride-demo-102 by Priya, 4 seats available)
    const bookingId = await rideService.bookRide({
      rideId: 'ride-demo-102',
      seatsBooked: 2,
      pickupNote: 'At BART entrance',
    });
    expect(bookingId).toBeTruthy();

    const updatedRide = await firstValueFrom(rideService.getRideById('ride-demo-102'));
    expect(updatedRide?.seatsAvailable).toBe(2);

    // Cancel booking and verify seats are restored
    await rideService.cancelBooking(bookingId);
    const restoredRide = await firstValueFrom(rideService.getRideById('ride-demo-102'));
    expect(restoredRide?.seatsAvailable).toBe(4);
  });
});
