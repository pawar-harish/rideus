import { CommonModule } from '@angular/common';
import type { AfterViewInit, ElementRef, OnDestroy } from '@angular/core';
import { Component, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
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
  IonNote,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendarOutline,
  carOutline,
  cashOutline,
  checkmarkCircleOutline,
  locateOutline,
  locationOutline,
  mapOutline,
  navigateOutline,
  peopleOutline,
  timeOutline,
} from 'ionicons/icons';

import { GoogleMapsService } from '../../../core/services/google-maps.service';
import type { GMap, PlaceSuggestion, RouteCalculationResult } from '../../../core/services/google-maps.types';
import { RideService } from '../../../core/services/ride.service';
import type { GeoPointLocation } from '../../../models/ride.model';

@Component({
  selector: 'app-post-ride',
  templateUrl: './post-ride.page.html',
  styleUrls: ['./post-ride.page.scss'],
  imports: [
    CommonModule,
    ReactiveFormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonItem,
    IonLabel,
    IonInput,
    IonTextarea,
    IonList,
    IonButton,
    IonIcon,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    IonToggle,
    IonChip,
    IonSpinner,
    IonNote,
  ],
})
export class PostRidePage implements AfterViewInit, OnDestroy {
  @ViewChild('postRideMap', { static: false }) mapElementRef?: ElementRef<HTMLElement>;

  private readonly fb = inject(FormBuilder);
  private readonly mapsService = inject(GoogleMapsService);
  private readonly rideService = inject(RideService);
  private readonly router = inject(Router);
  private readonly toastCtrl = inject(ToastController);

  readonly isMapsConfigured = this.mapsService.isConfigured();
  readonly originQuery = signal('');
  readonly destinationQuery = signal('');
  readonly originLocation = signal<GeoPointLocation | null>(null);
  readonly destinationLocation = signal<GeoPointLocation | null>(null);
  readonly originSuggestions = signal<PlaceSuggestion[]>([]);
  readonly destinationSuggestions = signal<PlaceSuggestion[]>([]);
  readonly routeSummary = signal<RouteCalculationResult | null>(null);
  readonly calculatingRoute = signal(false);
  readonly submitting = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly minDepartureIso = new Date().toISOString();
  readonly defaultDepartureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  private mapInstance: GMap | null = null;
  private autocompleteTimer: ReturnType<typeof setTimeout> | null = null;

  readonly rideForm = this.fb.nonNullable.group({
    departureTime: [this.defaultDepartureIso, Validators.required],
    seatsTotal: [3, [Validators.required, Validators.min(1), Validators.max(6)]],
    pricePerSeat: [20, [Validators.required, Validators.min(1), Validators.max(1000)]],
    notes: [''],
    instantBooking: [true],
    luggageAllowed: [true],
    airConditioned: [true],
    smokingAllowed: [false],
    petsAllowed: [false],
  });

  constructor() {
    addIcons({
      locateOutline,
      navigateOutline,
      locationOutline,
      mapOutline,
      calendarOutline,
      timeOutline,
      cashOutline,
      peopleOutline,
      carOutline,
      checkmarkCircleOutline,
    });
  }

  async ngAfterViewInit(): Promise<void> {
    if (this.mapElementRef?.nativeElement) {
      this.mapInstance = await this.mapsService.initMap(this.mapElementRef.nativeElement);
    }
  }

  ngOnDestroy(): void {
    if (this.autocompleteTimer) {
      clearTimeout(this.autocompleteTimer);
    }
    this.mapsService.clearRenderedOverlay();
  }

  onOriginInput(value: string): void {
    this.originQuery.set(value);
    this.originLocation.set(null);
    this.routeSummary.set(null);
    this.scheduleAutocomplete(value, 'origin');
  }

  onDestinationInput(value: string): void {
    this.destinationQuery.set(value);
    this.destinationLocation.set(null);
    this.routeSummary.set(null);
    this.scheduleAutocomplete(value, 'destination');
  }

  async selectPlace(suggestion: PlaceSuggestion, field: 'origin' | 'destination'): Promise<void> {
    const resolved = await this.mapsService.getPlaceDetails(suggestion.placeId, suggestion.description);
    if (!resolved) {
      this.errorMessage.set('Could not resolve coordinates for the selected location.');
      return;
    }

    this.errorMessage.set(null);
    if (field === 'origin') {
      this.originQuery.set(resolved.address);
      this.originLocation.set(resolved);
      this.originSuggestions.set([]);
    } else {
      this.destinationQuery.set(resolved.address);
      this.destinationLocation.set(resolved);
      this.destinationSuggestions.set([]);
    }

    await this.refreshRoutePreview();
  }

  onDepartureChange(value: string | string[] | null | undefined): void {
    if (typeof value === 'string' && value.length > 0) {
      this.rideForm.controls.departureTime.setValue(value);
    }
  }

  adjustSeats(delta: number): void {
    const current = this.rideForm.controls.seatsTotal.value;
    const next = Math.min(6, Math.max(1, current + delta));
    this.rideForm.controls.seatsTotal.setValue(next);
  }

  async onPublishRide(): Promise<void> {
    const origin = this.originLocation();
    const destination = this.destinationLocation();

    if (!origin || !destination) {
      this.errorMessage.set('Please select both an origin and a destination from the suggestions.');
      return;
    }

    if (this.rideForm.invalid) {
      this.rideForm.markAllAsTouched();
      return;
    }

    const raw = this.rideForm.getRawValue();
    const departureDate = new Date(raw.departureTime);
    if (Number.isNaN(departureDate.getTime()) || departureDate.getTime() <= Date.now()) {
      this.errorMessage.set('Please choose a future departure date and time.');
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    try {
      const route = this.routeSummary() ?? (await this.mapsService.calculateRoute(origin, destination));

      const rideId = await this.rideService.createRide({
        origin,
        destination,
        departureTime: departureDate,
        seatsTotal: raw.seatsTotal,
        pricePerSeat: Number(raw.pricePerSeat),
        currency: 'USD',
        routePolyline: route.polyline,
        distanceMeters: route.distanceMeters,
        distanceText: route.distanceText,
        durationSeconds: route.durationSeconds,
        durationText: route.durationText,
        notes: raw.notes,
        preferences: {
          instantBooking: raw.instantBooking,
          luggageAllowed: raw.luggageAllowed,
          airConditioned: raw.airConditioned,
          smokingAllowed: raw.smokingAllowed,
          petsAllowed: raw.petsAllowed,
        },
      });

      const toast = await this.toastCtrl.create({
        message: 'Your ride has been published!',
        duration: 2600,
        position: 'top',
        color: 'success',
      });
      await toast.present();
      await this.router.navigate(['/rides', rideId]);
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Unable to publish your ride.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async refreshRoutePreview(): Promise<void> {
    const origin = this.originLocation();
    const destination = this.destinationLocation();
    if (!origin || !destination) {
      return;
    }

    this.calculatingRoute.set(true);
    try {
      const route = await this.mapsService.calculateRoute(origin, destination);
      this.routeSummary.set(route);

      const suggestedFare = Math.max(5, Math.round((route.distanceMeters / 1000) * 0.25));
      this.rideForm.controls.pricePerSeat.setValue(suggestedFare);

      if (!this.mapInstance && this.mapElementRef?.nativeElement) {
        this.mapInstance = await this.mapsService.initMap(this.mapElementRef.nativeElement);
      }

      if (this.mapInstance) {
        await this.mapsService.renderRouteOnMap(this.mapInstance, origin, destination, route.polyline);
      }
    } finally {
      this.calculatingRoute.set(false);
    }
  }

  private scheduleAutocomplete(query: string, field: 'origin' | 'destination'): void {
    if (this.autocompleteTimer) {
      clearTimeout(this.autocompleteTimer);
    }

    if (query.trim().length < 2) {
      if (field === 'origin') {
        this.originSuggestions.set([]);
      } else {
        this.destinationSuggestions.set([]);
      }
      return;
    }

    this.autocompleteTimer = setTimeout(() => {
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
