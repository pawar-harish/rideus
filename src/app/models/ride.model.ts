import type { Timestamp } from '@angular/fire/firestore';

import type { VehicleInfo } from './user.model';

export interface GeoPointLocation {
  address: string;
  shortName: string;
  placeId?: string;
  lat: number;
  lng: number;
}

export type RideStatus = 'active' | 'full' | 'completed' | 'cancelled';

export interface DriverSnapshot {
  uid: string;
  fullName: string;
  phoneNumber: string;
  photoUrl?: string;
  rating: number;
  isVerified: boolean;
  vehicle?: VehicleInfo;
}

export interface RidePreferences {
  instantBooking: boolean;
  luggageAllowed: boolean;
  smokingAllowed: boolean;
  petsAllowed: boolean;
  airConditioned: boolean;
}

export interface Ride {
  id?: string;
  driverId: string;
  driver: DriverSnapshot;
  origin: GeoPointLocation;
  destination: GeoPointLocation;
  departureTime: Timestamp | Date;
  seatsTotal: number;
  seatsAvailable: number;
  pricePerSeat: number;
  currency: string;
  routePolyline: string;
  distanceMeters: number;
  distanceText: string;
  durationSeconds: number;
  durationText: string;
  notes?: string;
  preferences: RidePreferences;
  status: RideStatus;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface CreateRidePayload {
  origin: GeoPointLocation;
  destination: GeoPointLocation;
  departureTime: Date;
  seatsTotal: number;
  pricePerSeat: number;
  currency?: string;
  routePolyline: string;
  distanceMeters: number;
  distanceText: string;
  durationSeconds: number;
  durationText: string;
  notes?: string;
  preferences: RidePreferences;
}

export interface RideSearchFilters {
  originQuery?: string;
  destinationQuery?: string;
  originLocation?: GeoPointLocation | null;
  destinationLocation?: GeoPointLocation | null;
  departureDate?: string | null; // ISO YYYY-MM-DD
  minSeats?: number;
}
