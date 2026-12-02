import type { Timestamp } from '@angular/fire/firestore';

import type { GeoPointLocation } from './ride.model';

export type BookingStatus = 'confirmed' | 'pending' | 'cancelled' | 'completed';

export interface PassengerSnapshot {
  uid: string;
  fullName: string;
  phoneNumber: string;
  photoUrl?: string;
  isVerified: boolean;
}

export interface RideSummarySnapshot {
  driverId: string;
  driverName: string;
  driverPhone: string;
  origin: GeoPointLocation;
  destination: GeoPointLocation;
  departureTime: Timestamp | Date;
  pricePerSeat: number;
  currency: string;
}

export interface Booking {
  id?: string;
  rideId: string;
  passengerId: string;
  driverId: string;
  passenger: PassengerSnapshot;
  rideSummary: RideSummarySnapshot;
  seatsBooked: number;
  totalPrice: number;
  currency: string;
  pickupNote?: string;
  status: BookingStatus;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface CreateBookingPayload {
  rideId: string;
  seatsBooked: number;
  pickupNote?: string;
}
