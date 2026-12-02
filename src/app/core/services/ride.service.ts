import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  collectionData,
  doc,
  docData,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import type { Observable } from 'rxjs';
import { map } from 'rxjs';

import type { Booking, CreateBookingPayload } from '../../models/booking.model';
import type { CreateRidePayload, Ride, RideSearchFilters } from '../../models/ride.model';

import { AuthService } from './auth.service';
import { GoogleMapsService } from './google-maps.service';

export function toDate(value: Timestamp | Date | { seconds: number } | null | undefined): Date {
  if (!value) {
    return new Date();
  }
  if (value instanceof Date) {
    return value;
  }
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (typeof value === 'object' && 'seconds' in value && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  return new Date();
}

@Injectable({
  providedIn: 'root',
})
export class RideService {
  private readonly firestore = inject(Firestore);
  private readonly authService = inject(AuthService);
  private readonly mapsService = inject(GoogleMapsService);

  private readonly ridesCollection = collection(this.firestore, 'rides');
  private readonly bookingsCollection = collection(this.firestore, 'bookings');

  searchRides(filters: RideSearchFilters = {}): Observable<Ride[]> {
    const ridesQuery = query(this.ridesCollection, where('status', '==', 'active'), orderBy('departureTime', 'asc'));

    return (collectionData(ridesQuery, { idField: 'id' }) as Observable<Ride[]>).pipe(
      map((rides) => this.applySearchFilters(rides, filters)),
    );
  }

  getRideById(rideId: string): Observable<Ride | null> {
    const rideRef = doc(this.firestore, 'rides', rideId);
    return (docData(rideRef, { idField: 'id' }) as Observable<Ride | undefined>).pipe(map((ride) => ride ?? null));
  }

  getDriverRides(driverId: string): Observable<Ride[]> {
    const driverQuery = query(
      this.ridesCollection,
      where('driverId', '==', driverId),
      orderBy('departureTime', 'desc'),
    );
    return collectionData(driverQuery, { idField: 'id' }) as Observable<Ride[]>;
  }

  getMyBookings(passengerId: string): Observable<Booking[]> {
    const bookingsQuery = query(
      this.bookingsCollection,
      where('passengerId', '==', passengerId),
      orderBy('createdAt', 'desc'),
    );
    return collectionData(bookingsQuery, { idField: 'id' }) as Observable<Booking[]>;
  }

  getBookingsForRide(rideId: string): Observable<Booking[]> {
    const rideBookingsQuery = query(
      this.bookingsCollection,
      where('rideId', '==', rideId),
      orderBy('createdAt', 'desc'),
    );
    return collectionData(rideBookingsQuery, { idField: 'id' }) as Observable<Booking[]>;
  }

  async createRide(payload: CreateRidePayload): Promise<string> {
    const { user, profile } = await this.authService.waitForAuthState();
    if (!user || !profile) {
      throw new Error('You must be signed in to post a ride.');
    }
    if (profile.verificationStatus !== 'verified') {
      throw new Error('Your account must be verified before posting a ride.');
    }

    const rideDoc = {
      driverId: user.uid,
      driver: {
        uid: user.uid,
        fullName: profile.fullName,
        phoneNumber: profile.phoneNumber,
        photoUrl: profile.photoUrl ?? '',
        rating: profile.rating ?? 5.0,
        isVerified: true,
        ...(profile.vehicle ? { vehicle: profile.vehicle } : {}),
      },
      origin: payload.origin,
      destination: payload.destination,
      departureTime: Timestamp.fromDate(payload.departureTime),
      seatsTotal: payload.seatsTotal,
      seatsAvailable: payload.seatsTotal,
      pricePerSeat: payload.pricePerSeat,
      currency: payload.currency ?? 'USD',
      routePolyline: payload.routePolyline,
      distanceMeters: payload.distanceMeters,
      distanceText: payload.distanceText,
      durationSeconds: payload.durationSeconds,
      durationText: payload.durationText,
      notes: payload.notes?.trim() ?? '',
      preferences: payload.preferences,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(this.ridesCollection, rideDoc);
    return docRef.id;
  }

  async bookRide(payload: CreateBookingPayload): Promise<string> {
    const { user, profile } = await this.authService.waitForAuthState();
    if (!user || !profile) {
      throw new Error('You must be signed in to book a ride.');
    }
    if (profile.verificationStatus !== 'verified') {
      throw new Error('Please complete account verification before booking a ride.');
    }
    if (payload.seatsBooked < 1) {
      throw new Error('Please select at least 1 seat.');
    }

    const rideRef = doc(this.firestore, 'rides', payload.rideId);
    const bookingRef = doc(this.bookingsCollection);

    await runTransaction(this.firestore, async (transaction) => {
      const rideSnap = await transaction.get(rideRef);
      if (!rideSnap.exists()) {
        throw new Error('This ride is no longer available.');
      }

      const ride = rideSnap.data() as Ride;
      if (ride.driverId === user.uid) {
        throw new Error('You cannot book seats on your own ride.');
      }
      if (ride.status !== 'active') {
        throw new Error('This ride is no longer accepting bookings.');
      }
      if (ride.seatsAvailable < payload.seatsBooked) {
        throw new Error(`Only ${ride.seatsAvailable} seat(s) left on this ride.`);
      }

      const remainingSeats = ride.seatsAvailable - payload.seatsBooked;
      transaction.update(rideRef, {
        seatsAvailable: remainingSeats,
        status: remainingSeats === 0 ? 'full' : 'active',
        updatedAt: serverTimestamp(),
      });

      const bookingData = {
        rideId: payload.rideId,
        passengerId: user.uid,
        driverId: ride.driverId,
        passenger: {
          uid: user.uid,
          fullName: profile.fullName,
          phoneNumber: profile.phoneNumber,
          photoUrl: profile.photoUrl ?? '',
          isVerified: true,
        },
        rideSummary: {
          driverId: ride.driverId,
          driverName: ride.driver.fullName,
          driverPhone: ride.driver.phoneNumber,
          origin: ride.origin,
          destination: ride.destination,
          departureTime: ride.departureTime,
          pricePerSeat: ride.pricePerSeat,
          currency: ride.currency ?? 'USD',
        },
        seatsBooked: payload.seatsBooked,
        totalPrice: Number((ride.pricePerSeat * payload.seatsBooked).toFixed(2)),
        currency: ride.currency ?? 'USD',
        pickupNote: payload.pickupNote?.trim() ?? '',
        status: 'confirmed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      transaction.set(bookingRef, bookingData);
    });

    return bookingRef.id;
  }

  async cancelBooking(bookingId: string): Promise<void> {
    const { user } = await this.authService.waitForAuthState();
    if (!user) {
      throw new Error('You must be signed in to cancel a booking.');
    }

    const bookingRef = doc(this.firestore, 'bookings', bookingId);

    await runTransaction(this.firestore, async (transaction) => {
      const bookingSnap = await transaction.get(bookingRef);
      if (!bookingSnap.exists()) {
        throw new Error('Booking not found.');
      }

      const booking = bookingSnap.data() as Booking;
      if (booking.passengerId !== user.uid) {
        throw new Error('You are not authorized to cancel this booking.');
      }
      if (booking.status === 'cancelled') {
        return;
      }

      const rideRef = doc(this.firestore, 'rides', booking.rideId);
      const rideSnap = await transaction.get(rideRef);

      transaction.update(bookingRef, {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });

      if (rideSnap.exists()) {
        const ride = rideSnap.data() as Ride;
        if (ride.status !== 'cancelled' && ride.status !== 'completed') {
          const restoredSeats = Math.min(ride.seatsTotal, ride.seatsAvailable + booking.seatsBooked);
          transaction.update(rideRef, {
            seatsAvailable: restoredSeats,
            status: restoredSeats > 0 ? 'active' : ride.status,
            updatedAt: serverTimestamp(),
          });
        }
      }
    });
  }

  async cancelRide(rideId: string): Promise<void> {
    const { user } = await this.authService.waitForAuthState();
    if (!user) {
      throw new Error('You must be signed in to cancel a ride.');
    }

    const rideRef = doc(this.firestore, 'rides', rideId);
    await updateDoc(rideRef, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  }

  private applySearchFilters(rides: Ride[], filters: RideSearchFilters): Ride[] {
    const nowMs = Date.now();
    const minSeats = filters.minSeats ?? 1;
    const originQuery = filters.originQuery?.trim().toLowerCase() ?? '';
    const destinationQuery = filters.destinationQuery?.trim().toLowerCase() ?? '';
    const datePrefix = filters.departureDate?.slice(0, 10) ?? '';

    return rides.filter((ride) => {
      const departure = toDate(ride.departureTime);
      if (departure.getTime() < nowMs - 15 * 60 * 1000) {
        return false;
      }

      if (ride.seatsAvailable < minSeats) {
        return false;
      }

      if (datePrefix) {
        const rideLocalDate = this.toLocalDateString(departure);
        if (rideLocalDate !== datePrefix) {
          return false;
        }
      }

      if (filters.originLocation) {
        const distKm = this.mapsService.calculateDistanceKm(filters.originLocation, ride.origin);
        if (distKm > 50) {
          return false;
        }
      } else if (originQuery) {
        const originMatch =
          ride.origin.address.toLowerCase().includes(originQuery) ||
          ride.origin.shortName.toLowerCase().includes(originQuery);
        if (!originMatch) {
          return false;
        }
      }

      if (filters.destinationLocation) {
        const distKm = this.mapsService.calculateDistanceKm(filters.destinationLocation, ride.destination);
        if (distKm > 50) {
          return false;
        }
      } else if (destinationQuery) {
        const destMatch =
          ride.destination.address.toLowerCase().includes(destinationQuery) ||
          ride.destination.shortName.toLowerCase().includes(destinationQuery);
        if (!destMatch) {
          return false;
        }
      }

      return true;
    });
  }

  private toLocalDateString(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
