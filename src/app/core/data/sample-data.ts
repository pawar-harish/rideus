import type { Booking } from '../../models/booking.model';
import type { GeoPointLocation, Ride } from '../../models/ride.model';
import type { UserProfile } from '../../models/user.model';

export const DEMO_OTP_CODE = '123456';

export interface DemoAccountPreset {
  label: string;
  countryCode: string;
  localNumber: string;
  e164Phone: string;
  otpCode: string;
  description: string;
  profile: UserProfile | null;
}

export const SAMPLE_LOCATIONS: GeoPointLocation[] = [
  {
    placeId: 'fallback-sf',
    address: 'San Francisco, CA, USA',
    shortName: 'San Francisco',
    lat: 37.7749,
    lng: -122.4194,
  },
  {
    placeId: 'fallback-sj',
    address: 'San Jose, CA, USA',
    shortName: 'San Jose',
    lat: 37.3382,
    lng: -121.8863,
  },
  {
    placeId: 'fallback-oak',
    address: 'Oakland, CA, USA',
    shortName: 'Oakland',
    lat: 37.8044,
    lng: -122.2712,
  },
  {
    placeId: 'fallback-palo-alto',
    address: 'Palo Alto, CA, USA',
    shortName: 'Palo Alto',
    lat: 37.4419,
    lng: -122.143,
  },
  {
    placeId: 'fallback-sac',
    address: 'Sacramento, CA, USA',
    shortName: 'Sacramento',
    lat: 38.5816,
    lng: -121.4944,
  },
  {
    placeId: 'fallback-sc',
    address: 'Santa Cruz, CA, USA',
    shortName: 'Santa Cruz',
    lat: 36.9741,
    lng: -122.0308,
  },
  {
    placeId: 'fallback-la',
    address: 'Los Angeles, CA, USA',
    shortName: 'Los Angeles',
    lat: 34.0522,
    lng: -118.2437,
  },
  {
    placeId: 'fallback-sm',
    address: 'Santa Monica, CA, USA',
    shortName: 'Santa Monica',
    lat: 34.0195,
    lng: -118.4912,
  },
  {
    placeId: 'fallback-nyc',
    address: 'New York, NY, USA',
    shortName: 'New York',
    lat: 40.7128,
    lng: -74.006,
  },
  {
    placeId: 'fallback-bos',
    address: 'Boston, MA, USA',
    shortName: 'Boston',
    lat: 42.3601,
    lng: -71.0589,
  },
];

const now = new Date();

function hoursFromNow(hours: number): Date {
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

export const DEMO_ACCOUNT_PRESETS: DemoAccountPreset[] = [
  {
    label: 'Verified Driver (Sarah)',
    countryCode: '+1',
    localNumber: '4155550101',
    e164Phone: '+14155550101',
    otpCode: DEMO_OTP_CODE,
    description: 'Verified account with Toyota Prius · can post & book rides',
    profile: {
      uid: 'demo-user-sarah',
      phoneNumber: '+14155550101',
      fullName: 'Sarah Jenkins',
      email: 'sarah.jenkins@rideus.app',
      bio: 'Daily Bay Area commuter. Calm music and smooth highway cruising.',
      isProfileComplete: true,
      isDriverApproved: true,
      verificationStatus: 'verified',
      verification: {
        documentType: 'driving_license',
        documentNumber: 'CA-DL-8841209',
        frontImageUrl: 'assets/shapes.svg',
        submittedAt: hoursFromNow(-240),
        reviewedAt: hoursFromNow(-230),
      },
      vehicle: {
        make: 'Toyota',
        model: 'Prius',
        color: 'Pearl White',
        licensePlate: '8RDU412',
        year: 2023,
      },
      rating: 4.9,
      totalRides: 42,
      createdAt: hoursFromNow(-720),
      updatedAt: hoursFromNow(-24),
    },
  },
  {
    label: 'Verified Rider (Marcus)',
    countryCode: '+1',
    localNumber: '4155550102',
    e164Phone: '+14155550102',
    otpCode: DEMO_OTP_CODE,
    description: 'Verified passenger account · ready to book rides immediately',
    profile: {
      uid: 'demo-user-marcus',
      phoneNumber: '+14155550102',
      fullName: 'Marcus Chen',
      email: 'marcus.chen@rideus.app',
      bio: 'Product designer commuting between SF and South Bay.',
      isProfileComplete: true,
      isDriverApproved: true,
      verificationStatus: 'verified',
      verification: {
        documentType: 'national_id',
        documentNumber: 'ID-5521904',
        frontImageUrl: 'assets/shapes.svg',
        submittedAt: hoursFromNow(-180),
        reviewedAt: hoursFromNow(-175),
      },
      vehicle: {
        make: 'Honda',
        model: 'Civic',
        color: 'Cosmic Blue',
        licensePlate: '9KLM204',
        year: 2022,
      },
      rating: 4.8,
      totalRides: 19,
      createdAt: hoursFromNow(-500),
      updatedAt: hoursFromNow(-12),
    },
  },
  {
    label: 'Unverified User (Elena)',
    countryCode: '+1',
    localNumber: '4155550103',
    e164Phone: '+14155550103',
    otpCode: DEMO_OTP_CODE,
    description: 'Profile complete, ID unverified · tests VerificationGuard flow',
    profile: {
      uid: 'demo-user-elena',
      phoneNumber: '+14155550103',
      fullName: 'Elena Rodriguez',
      email: 'elena.rodriguez@rideus.app',
      bio: 'Grad student looking for weekend rides.',
      isProfileComplete: true,
      isDriverApproved: false,
      verificationStatus: 'unverified',
      rating: 5.0,
      totalRides: 0,
      createdAt: hoursFromNow(-48),
      updatedAt: hoursFromNow(-48),
    },
  },
  {
    label: 'New User Sign-Up',
    countryCode: '+1',
    localNumber: '4155550199',
    e164Phone: '+14155550199',
    otpCode: DEMO_OTP_CODE,
    description: 'Fresh phone number · walks through OTP, Profile Setup & ID Upload',
    profile: null,
  },
];

function findLocation(shortName: string): GeoPointLocation {
  return SAMPLE_LOCATIONS.find((loc) => loc.shortName === shortName) ?? SAMPLE_LOCATIONS[0];
}

export function createSampleRides(): Ride[] {
  const sf = findLocation('San Francisco');
  const sj = findLocation('San Jose');
  const oak = findLocation('Oakland');
  const paloAlto = findLocation('Palo Alto');
  const sac = findLocation('Sacramento');
  const santaCruz = findLocation('Santa Cruz');
  const la = findLocation('Los Angeles');
  const santaMonica = findLocation('Santa Monica');

  return [
    {
      id: 'ride-demo-101',
      driverId: 'demo-user-sarah',
      driver: {
        uid: 'demo-user-sarah',
        fullName: 'Sarah Jenkins',
        phoneNumber: '+14155550101',
        rating: 4.9,
        isVerified: true,
        vehicle: {
          make: 'Toyota',
          model: 'Prius',
          color: 'Pearl White',
          licensePlate: '8RDU412',
        },
      },
      origin: sf,
      destination: sj,
      departureTime: hoursFromNow(3),
      seatsTotal: 4,
      seatsAvailable: 3,
      pricePerSeat: 18,
      currency: 'USD',
      routePolyline: 'w{~eF~xuiV~d}@k}t@_g}@o|s@',
      distanceMeters: 78500,
      distanceText: '78.5 km',
      durationSeconds: 3420,
      durationText: '57 min',
      notes: 'Pickup right outside Ferry Building main arch. Space for 1 carry-on each.',
      preferences: {
        instantBooking: true,
        luggageAllowed: true,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: false,
      },
      status: 'active',
      createdAt: hoursFromNow(-5),
      updatedAt: hoursFromNow(-5),
    },
    {
      id: 'ride-demo-102',
      driverId: 'demo-user-priya',
      driver: {
        uid: 'demo-user-priya',
        fullName: 'Priya Patel',
        phoneNumber: '+14155550108',
        rating: 5.0,
        isVerified: true,
        vehicle: {
          make: 'Subaru',
          model: 'Outback',
          color: 'Forest Green',
          licensePlate: '7SUB910',
        },
      },
      origin: oak,
      destination: sac,
      departureTime: hoursFromNow(6),
      seatsTotal: 4,
      seatsAvailable: 4,
      pricePerSeat: 24,
      currency: 'USD',
      routePolyline: 'm_afFdxmhVqyvCeyuC',
      distanceMeters: 132000,
      distanceText: '132.0 km',
      durationSeconds: 5100,
      durationText: '1 hr 25 min',
      notes: 'Leaving from Rockridge BART station kiss-and-ride lane.',
      preferences: {
        instantBooking: true,
        luggageAllowed: true,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: true,
      },
      status: 'active',
      createdAt: hoursFromNow(-3),
      updatedAt: hoursFromNow(-3),
    },
    {
      id: 'ride-demo-103',
      driverId: 'demo-user-david',
      driver: {
        uid: 'demo-user-david',
        fullName: 'David Kim',
        phoneNumber: '+14155550112',
        rating: 4.85,
        isVerified: true,
        vehicle: {
          make: 'Tesla',
          model: 'Model 3',
          color: 'Midnight Silver',
          licensePlate: '9EVS301',
        },
      },
      origin: sf,
      destination: paloAlto,
      departureTime: hoursFromNow(22),
      seatsTotal: 3,
      seatsAvailable: 2,
      pricePerSeat: 14,
      currency: 'USD',
      routePolyline: 'w{~eF~xuiV~d}@k}t@',
      distanceMeters: 54000,
      distanceText: '54.0 km',
      durationSeconds: 2700,
      durationText: '45 min',
      notes: 'Express US-101 route, dropping near Stanford Shopping Center.',
      preferences: {
        instantBooking: true,
        luggageAllowed: false,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: false,
      },
      status: 'active',
      createdAt: hoursFromNow(-8),
      updatedAt: hoursFromNow(-8),
    },
    {
      id: 'ride-demo-104',
      driverId: 'demo-user-david',
      driver: {
        uid: 'demo-user-david',
        fullName: 'David Kim',
        phoneNumber: '+14155550112',
        rating: 4.85,
        isVerified: true,
        vehicle: {
          make: 'Tesla',
          model: 'Model 3',
          color: 'Midnight Silver',
          licensePlate: '9EVS301',
        },
      },
      origin: sj,
      destination: santaCruz,
      departureTime: hoursFromNow(28),
      seatsTotal: 3,
      seatsAvailable: 3,
      pricePerSeat: 12,
      currency: 'USD',
      routePolyline: '_{rdF~tpfVz|gBvfk@',
      distanceMeters: 52500,
      distanceText: '52.5 km',
      durationSeconds: 2580,
      durationText: '43 min',
      notes: 'Weekend coastal trip via Hwy 17. Surfboard rack available.',
      preferences: {
        instantBooking: true,
        luggageAllowed: true,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: false,
      },
      status: 'active',
      createdAt: hoursFromNow(-2),
      updatedAt: hoursFromNow(-2),
    },
    {
      id: 'ride-demo-105',
      driverId: 'demo-user-marcus',
      driver: {
        uid: 'demo-user-marcus',
        fullName: 'Marcus Chen',
        phoneNumber: '+14155550102',
        rating: 4.8,
        isVerified: true,
        vehicle: {
          make: 'Honda',
          model: 'Civic',
          color: 'Cosmic Blue',
          licensePlate: '9KLM204',
        },
      },
      origin: la,
      destination: santaMonica,
      departureTime: hoursFromNow(48),
      seatsTotal: 3,
      seatsAvailable: 2,
      pricePerSeat: 10,
      currency: 'USD',
      routePolyline: 'w`hoE~sjpU|~A|~d@',
      distanceMeters: 25600,
      distanceText: '25.6 km',
      durationSeconds: 1920,
      durationText: '32 min',
      notes: 'Pickup at Union Station West entrance.',
      preferences: {
        instantBooking: true,
        luggageAllowed: true,
        airConditioned: true,
        smokingAllowed: false,
        petsAllowed: false,
      },
      status: 'active',
      createdAt: hoursFromNow(-1),
      updatedAt: hoursFromNow(-1),
    },
  ];
}

export function createSampleBookings(): Booking[] {
  const sf = findLocation('San Francisco');
  const sj = findLocation('San Jose');
  const paloAlto = findLocation('Palo Alto');

  return [
    {
      id: 'booking-demo-501',
      rideId: 'ride-demo-103',
      passengerId: 'demo-user-sarah',
      driverId: 'demo-user-david',
      passenger: {
        uid: 'demo-user-sarah',
        fullName: 'Sarah Jenkins',
        phoneNumber: '+14155550101',
        isVerified: true,
      },
      rideSummary: {
        driverId: 'demo-user-david',
        driverName: 'David Kim',
        driverPhone: '+14155550112',
        origin: sf,
        destination: paloAlto,
        departureTime: hoursFromNow(22),
        pricePerSeat: 14,
        currency: 'USD',
      },
      seatsBooked: 1,
      totalPrice: 14,
      currency: 'USD',
      pickupNote: 'Waiting near Caltrain 4th & King corner',
      status: 'confirmed',
      createdAt: hoursFromNow(-4),
      updatedAt: hoursFromNow(-4),
    },
    {
      id: 'booking-demo-502',
      rideId: 'ride-demo-101',
      passengerId: 'demo-user-marcus',
      driverId: 'demo-user-sarah',
      passenger: {
        uid: 'demo-user-marcus',
        fullName: 'Marcus Chen',
        phoneNumber: '+14155550102',
        isVerified: true,
      },
      rideSummary: {
        driverId: 'demo-user-sarah',
        driverName: 'Sarah Jenkins',
        driverPhone: '+14155550101',
        origin: sf,
        destination: sj,
        departureTime: hoursFromNow(3),
        pricePerSeat: 18,
        currency: 'USD',
      },
      seatsBooked: 1,
      totalPrice: 18,
      currency: 'USD',
      pickupNote: 'I have one small backpack',
      status: 'confirmed',
      createdAt: hoursFromNow(-2),
      updatedAt: hoursFromNow(-2),
    },
  ];
}
