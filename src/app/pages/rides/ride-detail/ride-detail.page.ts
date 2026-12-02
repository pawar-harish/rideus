import { CommonModule } from '@angular/common';
import type { ElementRef, OnDestroy, OnInit } from '@angular/core';
import { Component, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  IonAvatar,
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonNote,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  carSportOutline,
  checkmarkCircleOutline,
  locationOutline,
  mapOutline,
  navigateOutline,
  shieldCheckmark,
  star,
  timeOutline,
  trashOutline,
} from 'ionicons/icons';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { GoogleMapsService } from '../../../core/services/google-maps.service';
import type { GMap } from '../../../core/services/google-maps.types';
import { RideService, toDate } from '../../../core/services/ride.service';
import type { Ride } from '../../../models/ride.model';

@Component({
  selector: 'app-ride-detail',
  templateUrl: './ride-detail.page.html',
  styleUrls: ['./ride-detail.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonHeader,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonIcon,
    IonChip,
    IonBadge,
    IonAvatar,
    IonItem,
    IonTextarea,
    IonSpinner,
    IonNote,
  ],
})
export class RideDetailPage implements OnInit, OnDestroy {
  @ViewChild('rideDetailMap', { static: false })
  set mapElement(ref: ElementRef<HTMLElement> | undefined) {
    this.mapElementRef = ref;
    if (ref && this.ride()) {
      void this.renderMapRoute(this.ride()!);
    }
  }

  private mapElementRef?: ElementRef<HTMLElement>;

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly rideService = inject(RideService);
  private readonly authService = inject(AuthService);
  private readonly mapsService = inject(GoogleMapsService);
  private readonly toastCtrl = inject(ToastController);
  private readonly alertCtrl = inject(AlertController);

  readonly isMapsConfigured = this.mapsService.isConfigured();
  readonly ride = signal<Ride | null>(null);
  readonly loading = signal(true);
  readonly bookingInProgress = signal(false);
  readonly seatsToBook = signal(1);
  readonly pickupNote = signal('');
  readonly errorMessage = signal<string | null>(null);

  readonly currentUser = this.authService.firebaseUser;
  readonly isVerified = this.authService.isVerified;

  readonly isOwnRide = computed(() => {
    const ride = this.ride();
    const user = this.currentUser();
    return Boolean(ride && user && ride.driverId === user.uid);
  });

  readonly totalPrice = computed(() => {
    const ride = this.ride();
    if (!ride) {
      return 0;
    }
    return Number((ride.pricePerSeat * this.seatsToBook()).toFixed(2));
  });

  private rideSub: Subscription | null = null;
  private mapInstance: GMap | null = null;

  constructor() {
    addIcons({
      shieldCheckmark,
      star,
      carSportOutline,
      timeOutline,
      locationOutline,
      navigateOutline,
      mapOutline,
      checkmarkCircleOutline,
      trashOutline,
    });
  }

  ngOnInit(): void {
    const rideId = this.route.snapshot.paramMap.get('id');
    if (!rideId) {
      this.loading.set(false);
      this.errorMessage.set('Invalid ride identifier.');
      return;
    }

    this.rideSub = this.rideService.getRideById(rideId).subscribe({
      next: (ride) => {
        this.ride.set(ride);
        this.loading.set(false);
        if (ride && this.seatsToBook() > Math.max(1, ride.seatsAvailable)) {
          this.seatsToBook.set(Math.max(1, ride.seatsAvailable));
        }
        if (ride && this.mapElementRef) {
          void this.renderMapRoute(ride);
        }
      },
      error: () => {
        this.loading.set(false);
        this.errorMessage.set('Could not load ride details.');
      },
    });
  }

  ngOnDestroy(): void {
    this.rideSub?.unsubscribe();
    this.mapsService.clearRenderedOverlay();
  }

  adjustSeats(delta: number): void {
    const maxSeats = Math.max(1, this.ride()?.seatsAvailable ?? 1);
    const next = Math.min(maxSeats, Math.max(1, this.seatsToBook() + delta));
    this.seatsToBook.set(next);
  }

  async onBookRide(): Promise<void> {
    const ride = this.ride();
    if (!ride?.id) {
      return;
    }

    const { user, profile } = await this.authService.waitForAuthState();
    const currentUrl = `/rides/${ride.id}`;

    if (!user) {
      await this.router.navigate(['/auth'], { queryParams: { returnUrl: currentUrl } });
      return;
    }

    if (!profile?.isProfileComplete) {
      await this.router.navigate(['/auth'], {
        queryParams: { step: 'profile', returnUrl: currentUrl },
      });
      return;
    }

    if (profile.verificationStatus !== 'verified') {
      await this.router.navigate(['/verification'], {
        queryParams: { returnUrl: currentUrl, reason: 'verification_required' },
      });
      return;
    }

    this.bookingInProgress.set(true);
    this.errorMessage.set(null);

    try {
      await this.rideService.bookRide({
        rideId: ride.id,
        seatsBooked: this.seatsToBook(),
        pickupNote: this.pickupNote(),
      });

      const toast = await this.toastCtrl.create({
        message: 'Seat(s) booked! Have a safe trip.',
        duration: 2800,
        position: 'top',
        color: 'success',
      });
      await toast.present();
      await this.router.navigate(['/tabs/my-bookings']);
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Unable to complete booking.');
    } finally {
      this.bookingInProgress.set(false);
    }
  }

  async onCancelRide(): Promise<void> {
    const ride = this.ride();
    if (!ride?.id) {
      return;
    }

    const alert = await this.alertCtrl.create({
      header: 'Cancel Ride',
      message: 'Are you sure you want to cancel this ride for all passengers?',
      buttons: [
        { text: 'Keep Ride', role: 'cancel' },
        {
          text: 'Cancel Ride',
          role: 'destructive',
          handler: () => {
            void this.performCancelRide(ride.id!);
          },
        },
      ],
    });
    await alert.present();
  }

  formatDeparture(value: Ride['departureTime']): Date {
    return toDate(value);
  }

  getInitials(name: string): string {
    return name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  }

  private async performCancelRide(rideId: string): Promise<void> {
    this.bookingInProgress.set(true);
    try {
      await this.rideService.cancelRide(rideId);
      const toast = await this.toastCtrl.create({
        message: 'Ride cancelled.',
        duration: 2500,
        position: 'top',
        color: 'medium',
      });
      await toast.present();
    } finally {
      this.bookingInProgress.set(false);
    }
  }

  private async renderMapRoute(ride: Ride): Promise<void> {
    if (!this.mapElementRef?.nativeElement || !this.isMapsConfigured) {
      return;
    }

    if (!this.mapInstance) {
      this.mapInstance = await this.mapsService.initMap(this.mapElementRef.nativeElement, {
        center: { lat: ride.origin.lat, lng: ride.origin.lng },
        zoom: 10,
      });
    }

    if (this.mapInstance) {
      await this.mapsService.renderRouteOnMap(this.mapInstance, ride.origin, ride.destination, ride.routePolyline);
    }
  }
}
