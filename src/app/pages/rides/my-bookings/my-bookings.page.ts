import { CommonModule } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AlertController,
  IonBadge,
  IonButton,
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
  searchOutline,
  ticketOutline,
} from 'ionicons/icons';
import type { Subscription } from 'rxjs';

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
      searchOutline,
      addCircleOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const { user } = await this.authService.waitForAuthState();
    if (!user) {
      this.loading.set(false);
      return;
    }

    this.bookingsSub = this.rideService.getMyBookings(user.uid).subscribe({
      next: (items) => {
        this.bookings.set(items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });

    this.postedSub = this.rideService.getDriverRides(user.uid).subscribe({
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
