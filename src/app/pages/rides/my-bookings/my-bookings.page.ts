import { CommonModule } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AlertController,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  calendarOutline,
  carOutline,
  closeCircleOutline,
  openOutline,
  refreshOutline,
  searchOutline,
  ticketOutline,
} from 'ionicons/icons';
import { type Subscription, of, switchMap } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { RideService, toDate } from '../../../core/services/ride.service';
import type { Booking } from '../../../models/booking.model';
import type { Ride } from '../../../models/ride.model';

type BookingsTab = 'booked' | 'posted';

@Component({
  selector: 'app-my-bookings',
  templateUrl: './my-bookings.page.html',
  styleUrls: ['./my-bookings.page.scss'],
  imports: [
    CommonModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonTitle,
    IonContent,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonBadge,
    IonButton,
    IonIcon,
    IonSpinner,
  ],
})
export class MyBookingsPage implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly rideService = inject(RideService);
  private readonly alertCtrl = inject(AlertController);
  private readonly toastCtrl = inject(ToastController);

  readonly isMockMode = this.rideService.isMockMode;
  readonly activeTab = signal<BookingsTab>('booked');
  readonly bookings = signal<Booking[]>([]);
  readonly postedRides = signal<Ride[]>([]);
  readonly loading = signal(true);

  private bookingsSub: Subscription | null = null;
  private postedSub: Subscription | null = null;

  constructor() {
    addIcons({
      ticketOutline,
      carOutline,
      calendarOutline,
      closeCircleOutline,
      openOutline,
      refreshOutline,
      searchOutline,
      addCircleOutline,
    });
  }

  ngOnInit(): void {
    this.bookingsSub = this.authService.firebaseUser$
      .pipe(switchMap((user) => (user ? this.rideService.getMyBookings(user.uid) : of([]))))
      .subscribe({
        next: (items) => {
          this.bookings.set(items);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });

    this.postedSub = this.authService.firebaseUser$
      .pipe(switchMap((user) => (user ? this.rideService.getDriverRides(user.uid) : of([]))))
      .subscribe({
        next: (items) => {
          this.postedRides.set(items);
        },
      });
  }

  ngOnDestroy(): void {
    this.bookingsSub?.unsubscribe();
    this.postedSub?.unsubscribe();
  }

  onTabChange(value: string | undefined): void {
    if (value === 'booked' || value === 'posted') {
      this.activeTab.set(value);
    }
  }

  async onCancelBooking(booking: Booking): Promise<void> {
    if (!booking.id) {
      return;
    }

    const alert = await this.alertCtrl.create({
      header: 'Cancel Booking',
      message: `Cancel ${booking.seatsBooked} seat(s) from ${booking.rideSummary.origin.shortName} to ${booking.rideSummary.destination.shortName}?`,
      buttons: [
        { text: 'Keep Booking', role: 'cancel' },
        {
          text: 'Cancel Booking',
          role: 'destructive',
          handler: () => {
            void this.executeCancelBooking(booking.id!);
          },
        },
      ],
    });
    await alert.present();
  }

  async onCancelRide(ride: Ride): Promise<void> {
    if (!ride.id) {
      return;
    }

    const alert = await this.alertCtrl.create({
      header: 'Cancel Posted Ride',
      message: `Are you sure you want to cancel your ride from ${ride.origin.shortName} to ${ride.destination.shortName}?`,
      buttons: [
        { text: 'Keep Ride', role: 'cancel' },
        {
          text: 'Cancel Ride',
          role: 'destructive',
          handler: () => {
            void this.executeCancelRide(ride.id!);
          },
        },
      ],
    });
    await alert.present();
  }

  async onResetSampleData(): Promise<void> {
    this.rideService.resetSampleData();
    const toast = await this.toastCtrl.create({
      message: 'Sample rides and bookings restored.',
      duration: 2400,
      position: 'top',
      color: 'medium',
    });
    await toast.present();
  }

  formatDate(value: Booking['rideSummary']['departureTime'] | Ride['departureTime']): Date {
    return toDate(value);
  }

  private async executeCancelBooking(bookingId: string): Promise<void> {
    await this.rideService.cancelBooking(bookingId);
    const toast = await this.toastCtrl.create({
      message: 'Booking cancelled and seat(s) released.',
      duration: 2500,
      position: 'top',
      color: 'medium',
    });
    await toast.present();
  }

  private async executeCancelRide(rideId: string): Promise<void> {
    await this.rideService.cancelRide(rideId);
    const toast = await this.toastCtrl.create({
      message: 'Posted ride cancelled.',
      duration: 2500,
      position: 'top',
      color: 'medium',
    });
    await toast.present();
  }
}
