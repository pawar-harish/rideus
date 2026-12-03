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
import { BehaviorSubject, type Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import type { Booking, CreateBookingPayload } from '../../models/booking.model';
import type { CreateRidePayload, Ride, RideSearchFilters } from '../../models/ride.model';
import { createSampleBookings, createSampleRides } from '../data/sample-data';

import { AuthService } from './auth.service';
import { GoogleMapsService } from './google-maps.service';

const DEMO_RIDES_KEY = 'rideus_demo_rides_v1';
const DEMO_BOOKINGS_KEY = 'rideus_demo_bookings_v1';

export function toDate(value: Timestamp | Date | string | { seconds: number } | null | undefined): Date {
  if (!value) {
    return new Date();
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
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
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly authService = inject(AuthService);
  private readonly mapsService = inject(GoogleMapsService);

  readonly isMockMode = environment.useMockData;

  private readonly mockRidesSubject = new BehaviorSubject<Ride[]>([]);
  private readonly mockBookingsSubject = new BehaviorSubject<Booking[]>([]);

  constructor() {
    if (this.isMockMode) {
      this.initializeMockStore();
    }
  }

  searchRides(filters: RideSearchFilters = {}): Observable<Ride[]> {
    if (this.isMockMode) {
      return this.mockRidesSubject.asObservable().pipe(
        map((rides) =>
          rides
            .filter((r) => r.status === 'active')
            .sort((a, b) => toDate(a.departureTime).getTime() - toDate(b.departureTime).getTime()),
        ),
        map((rides) => this.applySearchFilters(rides, filters)),
      );
    }

    const db = this.requireFirestore();
    const ridesQuery = query(collection(db, 'rides'), where('status', '==', 'active'), orderBy('departureTime', 'asc'));

    return (collectionData(ridesQuery, { idField: 'id' }) as Observable<Ride[]>).pipe(
      map((rides) => this.applySearchFilters(rides, filters)),
    );
  }

  getRideById(rideId: string): Observable<Ride | null> {
    if (this.isMockMode) {
      return this.mockRidesSubject.asObservable().pipe(map((rides) => rides.find((r) => r.id === rideId) ?? null));
    }

    const rideRef = doc(this.requireFirestore(), 'rides', rideId);
    return (docData(rideRef, { idField: 'id' }) as Observable<Ride | undefined>).pipe(map((ride) => ride ?? null));
  }

  getDriverRides(driverId: string): Observable<Ride[]> {
    if (this.isMockMode) {
      return this.mockRidesSubject
        .asObservable()
        .pipe(
          map((rides) =>
            rides
              .filter((r) => r.driverId === driverId)
              .sort((a, b) => toDate(b.departureTime).getTime() - toDate(a.departureTime).getTime()),
          ),
        );
    }

    const driverQuery = query(
      collection(this.requireFirestore(), 'rides'),
      where('driverId', '==', driverId),
      orderBy('departureTime', 'desc'),
    );
    return collectionData(driverQuery, { idField: 'id' }) as Observable<Ride[]>;
  }

  getMyBookings(passengerId: string): Observable<Booking[]> {
    if (this.isMockMode) {
      return this.mockBookingsSubject
        .asObservable()
        .pipe(
          map((bookings) =>
            bookings
              .filter((b) => b.passengerId === passengerId)
              .sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime()),
          ),
        );
    }

    const bookingsQuery = query(
      collection(this.requireFirestore(), 'bookings'),
      where('passengerId', '==', passengerId),
      orderBy('createdAt', 'desc'),
    );
    return collectionData(bookingsQuery, { idField: 'id' }) as Observable<Booking[]>;
  }

  getBookingsForRide(rideId: string): Observable<Booking[]> {
    if (this.isMockMode) {
      return this.mockBookingsSubject
        .asObservable()
        .pipe(
          map((bookings) =>
            bookings
              .filter((b) => b.rideId === rideId)
              .sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime()),
          ),
        );
    }

    const rideBookingsQuery = query(
      collection(this.requireFirestore(), 'bookings'),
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

    if (this.isMockMode) {
      const now = new Date();
      const rideId = `ride-demo-${Date.now()}`;
      const newRide: Ride = {
        id: rideId,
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
        departureTime: payload.departureTime,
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
        createdAt: now,
        updatedAt: now,
      };

      const nextRides = [newRide, ...this.mockRidesSubject.value];
      this.updateMockRides(nextRides);
      return rideId;
    }

    const db = this.requireFirestore();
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

    const docRef = await addDoc(collection(db, 'rides'), rideDoc);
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

    if (this.isMockMode) {
      const rides = [...this.mockRidesSubject.value];
      const rideIndex = rides.findIndex((r) => r.id === payload.rideId);
      if (rideIndex === -1) {
        throw new Error('This ride is no longer available.');
      }

      const ride = rides[rideIndex];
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
      const now = new Date();
      rides[rideIndex] = {
        ...ride,
        seatsAvailable: remainingSeats,
        status: remainingSeats === 0 ? 'full' : 'active',
        updatedAt: now,
      };
      this.updateMockRides(rides);

      const bookingId = `booking-demo-${Date.now()}`;
      const newBooking: Booking = {
        id: bookingId,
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
        createdAt: now,
        updatedAt: now,
      };

      this.updateMockBookings([newBooking, ...this.mockBookingsSubject.value]);
      return bookingId;
    }

    const db = this.requireFirestore();
    const rideRef = doc(db, 'rides', payload.rideId);
    const bookingRef = doc(collection(db, 'bookings'));

    await runTransaction(db, async (transaction) => {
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

    if (this.isMockMode) {
      const bookings = [...this.mockBookingsSubject.value];
      const bookingIndex = bookings.findIndex((b) => b.id === bookingId);
      if (bookingIndex === -1) {
        throw new Error('Booking not found.');
      }

      const booking = bookings[bookingIndex];
      if (booking.passengerId !== user.uid) {
        throw new Error('You are not authorized to cancel this booking.');
      }
      if (booking.status === 'cancelled') {
        return;
      }

      const now = new Date();
      bookings[bookingIndex] = {
        ...booking,
        status: 'cancelled',
        updatedAt: now,
      };
      this.updateMockBookings(bookings);

      const rides = [...this.mockRidesSubject.value];
      const rideIndex = rides.findIndex((r) => r.id === booking.rideId);
      if (rideIndex !== -1) {
        const ride = rides[rideIndex];
        if (ride.status !== 'cancelled' && ride.status !== 'completed') {
          const restoredSeats = Math.min(ride.seatsTotal, ride.seatsAvailable + booking.seatsBooked);
          rides[rideIndex] = {
            ...ride,
            seatsAvailable: restoredSeats,
            status: restoredSeats > 0 ? 'active' : ride.status,
            updatedAt: now,
          };
          this.updateMockRides(rides);
        }
      }
      return;
    }

    const db = this.requireFirestore();
    const bookingRef = doc(db, 'bookings', bookingId);

    await runTransaction(db, async (transaction) => {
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

      const rideRef = doc(db, 'rides', booking.rideId);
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

    if (this.isMockMode) {
      const rides = [...this.mockRidesSubject.value];
      const rideIndex = rides.findIndex((r) => r.id === rideId);
      if (rideIndex === -1) {
        return;
      }
      if (rides[rideIndex].driverId !== user.uid) {
        throw new Error('You are not authorized to cancel this ride.');
      }
      rides[rideIndex] = {
        ...rides[rideIndex],
        status: 'cancelled',
        updatedAt: new Date(),
      };
      this.updateMockRides(rides);
      return;
    }

    const rideRef = doc(this.requireFirestore(), 'rides', rideId);
    await updateDoc(rideRef, {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  }

  resetSampleData(): void {
    if (!this.isMockMode) {
      return;
    }
    this.updateMockRides(createSampleRides());
    this.updateMockBookings(createSampleBookings());
  }

  private initializeMockStore(): void {
    const storedRides = this.readJson<Ride[]>(DEMO_RIDES_KEY);
    const storedBookings = this.readJson<Booking[]>(DEMO_BOOKINGS_KEY);

    this.mockRidesSubject.next(storedRides?.length ? storedRides : createSampleRides());
    this.mockBookingsSubject.next(storedBookings ?? createSampleBookings());
  }

  private updateMockRides(rides: Ride[]): void {
    this.mockRidesSubject.next(rides);
    this.writeJson(DEMO_RIDES_KEY, rides);
  }

  private updateMockBookings(bookings: Booking[]): void {
    this.mockBookingsSubject.next(bookings);
    this.writeJson(DEMO_BOOKINGS_KEY, bookings);
  }

  private readJson<T>(key: string): T | null {
    try {
      if (typeof localStorage === 'undefined') {
        return null;
      }
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  private writeJson(key: string, value: unknown): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(value));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private requireFirestore(): Firestore {
    if (!this.firestore) {
      throw new Error('Firebase Firestore provider is not configured.');
    }
    return this.firestore;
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
