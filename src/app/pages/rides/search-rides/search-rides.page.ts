import { CommonModule } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonAvatar,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonChip,
  IonContent,
  IonDatetime,
  IonDatetimeButton,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  calendarOutline,
  carOutline,
  closeCircleOutline,
  locateOutline,
  locationOutline,
  navigateOutline,
  personCircleOutline,
  searchOutline,
  shieldCheckmark,
  star,
  swapVerticalOutline,
  timeOutline,
} from 'ionicons/icons';
import type { Subscription } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { GoogleMapsService } from '../../../core/services/google-maps.service';
import type { PlaceSuggestion } from '../../../core/services/google-maps.types';
import { RideService, toDate } from '../../../core/services/ride.service';
import type { GeoPointLocation, Ride } from '../../../models/ride.model';

@Component({
  selector: 'app-search-rides',
  templateUrl: './search-rides.page.html',
  styleUrls: ['./search-rides.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
    IonInput,
    IonList,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    IonChip,
    IonBadge,
    IonAvatar,
    IonSpinner,
    IonRefresher,
    IonRefresherContent,
  ],
})
export class SearchRidesPage implements OnInit, OnDestroy {
  private readonly rideService = inject(RideService);
  private readonly mapsService = inject(GoogleMapsService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly userProfile = this.authService.userProfile;
  readonly isAuthenticated = this.authService.isAuthenticated;

  readonly originQuery = signal('');
  readonly destinationQuery = signal('');
  readonly originLocation = signal<GeoPointLocation | null>(null);
  readonly destinationLocation = signal<GeoPointLocation | null>(null);
  readonly originSuggestions = signal<PlaceSuggestion[]>([]);
  readonly destinationSuggestions = signal<PlaceSuggestion[]>([]);
  readonly selectedDate = signal<string | null>(null);
  readonly minSeats = signal(1);
  readonly minDateIso = new Date().toISOString();

  readonly rides = signal<Ride[]>([]);
  readonly loading = signal(true);

  private ridesSub: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    addIcons({
      searchOutline,
      locationOutline,
      navigateOutline,
      swapVerticalOutline,
      calendarOutline,
      closeCircleOutline,
      shieldCheckmark,
      star,
      carOutline,
      timeOutline,
      personCircleOutline,
      addCircleOutline,
      locateOutline,
    });
  }

  ngOnInit(): void {
    this.loadRides();
  }

  ngOnDestroy(): void {
    this.ridesSub?.unsubscribe();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  onOriginInput(value: string): void {
    this.originQuery.set(value);
    this.originLocation.set(null);
    this.schedulePlaceAutocomplete(value, 'origin');
  }

  onDestinationInput(value: string): void {
    this.destinationQuery.set(value);
    this.destinationLocation.set(null);
    this.schedulePlaceAutocomplete(value, 'destination');
  }

  async selectSuggestion(suggestion: PlaceSuggestion, field: 'origin' | 'destination'): Promise<void> {
    const resolved = await this.mapsService.getPlaceDetails(suggestion.placeId, suggestion.description);

    if (field === 'origin') {
      this.originQuery.set(suggestion.mainText);
      this.originLocation.set(resolved);
      this.originSuggestions.set([]);
    } else {
      this.destinationQuery.set(suggestion.mainText);
      this.destinationLocation.set(resolved);
      this.destinationSuggestions.set([]);
    }

    this.loadRides();
  }

  swapLocations(): void {
    const prevOriginText = this.originQuery();
    const prevOriginLoc = this.originLocation();
    this.originQuery.set(this.destinationQuery());
    this.originLocation.set(this.destinationLocation());
    this.destinationQuery.set(prevOriginText);
    this.destinationLocation.set(prevOriginLoc);
    this.loadRides();
  }

  onDateChange(value: string | string[] | null | undefined): void {
    if (typeof value === 'string' && value.length > 0) {
      this.selectedDate.set(value.slice(0, 10));
    } else {
      this.selectedDate.set(null);
    }
    this.loadRides();
  }

  clearDateFilter(): void {
    this.selectedDate.set(null);
    this.loadRides();
  }

  adjustSeats(delta: number): void {
    const next = Math.min(6, Math.max(1, this.minSeats() + delta));
    this.minSeats.set(next);
    this.loadRides();
  }

  loadRides(refresherEvent?: CustomEvent): void {
    this.loading.set(true);
    this.ridesSub?.unsubscribe();

    this.ridesSub = this.rideService
      .searchRides({
        originQuery: this.originQuery(),
        destinationQuery: this.destinationQuery(),
        originLocation: this.originLocation(),
        destinationLocation: this.destinationLocation(),
        departureDate: this.selectedDate(),
        minSeats: this.minSeats(),
      })
      .subscribe({
        next: (results) => {
          this.rides.set(results);
          this.loading.set(false);
          (refresherEvent?.target as { complete?: () => void } | undefined)?.complete?.();
        },
        error: () => {
          this.loading.set(false);
          (refresherEvent?.target as { complete?: () => void } | undefined)?.complete?.();
        },
      });
  }

  openRideDetail(ride: Ride): void {
    if (!ride.id) {
      return;
    }
    void this.router.navigate(['/rides', ride.id]);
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

  private schedulePlaceAutocomplete(query: string, field: 'origin' | 'destination'): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    if (query.trim().length < 2) {
      if (field === 'origin') {
        this.originSuggestions.set([]);
      } else {
        this.destinationSuggestions.set([]);
      }
      return;
    }

    this.searchTimer = setTimeout(() => {
      void this.mapsService.searchPlaces(query).then((results) => {
        if (field === 'origin') {
          this.originSuggestions.set(results);
        } else {
          this.destinationSuggestions.set(results);
        }
      });
    }, 220);
  }
}
