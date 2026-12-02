import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import { environment } from '../../../environments/environment';
import type { GeoPointLocation } from '../../models/ride.model';

import type {
  GMap,
  GMapOptions,
  GMarker,
  GPolyline,
  GoogleMapsNamespace,
  LatLngLiteral,
  PlaceSuggestion,
  RouteCalculationResult,
  WindowWithGoogleMaps,
} from './google-maps.types';

const FALLBACK_CITIES: GeoPointLocation[] = [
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
    placeId: 'fallback-la',
    address: 'Los Angeles, CA, USA',
    shortName: 'Los Angeles',
    lat: 34.0522,
    lng: -118.2437,
  },
  {
    placeId: 'fallback-nyc',
    address: 'New York, NY, USA',
    shortName: 'New York',
    lat: 40.7128,
    lng: -74.006,
  },
];

@Injectable({
  providedIn: 'root',
})
export class GoogleMapsService {
  private readonly document = inject(DOCUMENT);
  private loadPromise: Promise<GoogleMapsNamespace | null> | null = null;
  private activeRenderedOverlay: { markers: GMarker[]; polyline: GPolyline } | null = null;

  isConfigured(): boolean {
    const key = environment.googleMapsApiKey?.trim() ?? '';
    return key.length > 0 && key !== 'YOUR_GOOGLE_MAPS_API_KEY';
  }

  async load(): Promise<GoogleMapsNamespace | null> {
    const win = this.getWindow();
    if (win?.google?.maps) {
      return win.google.maps;
    }

    if (!this.isConfigured() || !win) {
      return null;
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = new Promise<GoogleMapsNamespace | null>((resolve) => {
      const existingScript = this.document.querySelector('script[data-rideus-gmaps="true"]');
      if (existingScript && win.google?.maps) {
        resolve(win.google.maps);
        return;
      }

      win.__rideusGoogleMapsReady = () => {
        resolve(win.google?.maps ?? null);
      };

      const script = this.document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
        environment.googleMapsApiKey,
      )}&libraries=places,geometry&v=weekly&callback=__rideusGoogleMapsReady`;
      script.async = true;
      script.defer = true;
      script.setAttribute('data-rideus-gmaps', 'true');
      script.onerror = () => {
        this.loadPromise = null;
        resolve(null);
      };

      this.document.head.appendChild(script);
    });

    return this.loadPromise;
  }

  async initMap(container: HTMLElement, options?: Partial<GMapOptions>): Promise<GMap | null> {
    const maps = await this.load();
    if (!maps) {
      return null;
    }

    const defaultOptions: GMapOptions = {
      center: options?.center ?? { lat: 37.7749, lng: -122.4194 },
      zoom: options?.zoom ?? 11,
      disableDefaultUI: options?.disableDefaultUI ?? false,
      zoomControl: options?.zoomControl ?? true,
      mapTypeControl: options?.mapTypeControl ?? false,
      streetViewControl: options?.streetViewControl ?? false,
      fullscreenControl: options?.fullscreenControl ?? false,
    };

    return new maps.Map(container, defaultOptions);
  }

  async searchPlaces(query: string): Promise<PlaceSuggestion[]> {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return [];
    }

    const maps = await this.load();
    if (maps?.places?.AutocompleteService) {
      const service = new maps.places.AutocompleteService();
      const predictions = await new Promise<PlaceSuggestion[]>((resolve) => {
        service.getPlacePredictions({ input: trimmed }, (results, status) => {
          if (status !== 'OK' || !results) {
            resolve([]);
            return;
          }
          resolve(
            results.map((item) => ({
              placeId: item.place_id,
              description: item.description,
              mainText: item.structured_formatting?.main_text ?? item.description,
              secondaryText: item.structured_formatting?.secondary_text ?? '',
            })),
          );
        });
      });

      if (predictions.length > 0) {
        return predictions;
      }
    }

    return this.searchFallbackPlaces(trimmed);
  }

  async getPlaceDetails(placeId: string, fallbackText?: string): Promise<GeoPointLocation | null> {
    if (placeId.startsWith('fallback-')) {
      const match = FALLBACK_CITIES.find((city) => city.placeId === placeId);
      return match ?? null;
    }

    const maps = await this.load();
    if (maps?.places?.PlacesService) {
      const helperEl = this.document.createElement('div');
      const service = new maps.places.PlacesService(helperEl);

      const resolved = await new Promise<GeoPointLocation | null>((resolve) => {
        service.getDetails(
          {
            placeId,
            fields: ['place_id', 'name', 'formatted_address', 'geometry'],
          },
          (place, status) => {
            if (status !== 'OK' || !place?.geometry?.location) {
              resolve(null);
              return;
            }
            const address = place.formatted_address ?? place.name ?? fallbackText ?? '';
            resolve({
              placeId: place.place_id ?? placeId,
              address,
              shortName: place.name ?? this.extractShortName(address),
              lat: place.geometry.location.lat(),
              lng: place.geometry.location.lng(),
            });
          },
        );
      });

      if (resolved) {
        return resolved;
      }
    }

    if (fallbackText) {
      return this.geocodeAddress(fallbackText);
    }
    return null;
  }

  async geocodeAddress(address: string): Promise<GeoPointLocation | null> {
    const trimmed = address.trim();
    if (!trimmed) {
      return null;
    }

    const maps = await this.load();
    if (maps?.Geocoder) {
      const geocoder = new maps.Geocoder();
      const result = await new Promise<GeoPointLocation | null>((resolve) => {
        geocoder.geocode({ address: trimmed }, (results, status) => {
          const first = results?.[0];
          if (status !== 'OK' || !first) {
            resolve(null);
            return;
          }
          resolve({
            placeId: first.place_id,
            address: first.formatted_address,
            shortName: this.extractShortName(first.formatted_address),
            lat: first.geometry.location.lat(),
            lng: first.geometry.location.lng(),
          });
        });
      });

      if (result) {
        return result;
      }
    }

    const fallbackMatch = FALLBACK_CITIES.find((c) => c.address.toLowerCase().includes(trimmed.toLowerCase()));
    return fallbackMatch ?? null;
  }

  async calculateRoute(origin: GeoPointLocation, destination: GeoPointLocation): Promise<RouteCalculationResult> {
    const maps = await this.load();

    if (maps?.DirectionsService) {
      const directionsService = new maps.DirectionsService();
      const result = await new Promise<RouteCalculationResult | null>((resolve) => {
        directionsService.route(
          {
            origin: { lat: origin.lat, lng: origin.lng },
            destination: { lat: destination.lat, lng: destination.lng },
            travelMode: maps.TravelMode.DRIVING,
          },
          (response, status) => {
            const route = response?.routes?.[0];
            if (status !== 'OK' || !route) {
              resolve(null);
              return;
            }

            const leg = route.legs?.[0];
            const rawPolyline =
              typeof route.overview_polyline === 'string'
                ? route.overview_polyline
                : (route.overview_polyline?.points ?? '');

            const path = rawPolyline
              ? this.decodePolyline(rawPolyline)
              : (route.overview_path?.map((p) => ({ lat: p.lat(), lng: p.lng() })) ?? [
                  { lat: origin.lat, lng: origin.lng },
                  { lat: destination.lat, lng: destination.lng },
                ]);

            const distanceMeters =
              leg?.distance?.value ?? Math.round(this.calculateDistanceKm(origin, destination) * 1000);
            const durationSeconds = leg?.duration?.value ?? Math.round((distanceMeters / 1000 / 60) * 3600);

            resolve({
              polyline: rawPolyline || this.encodePolyline(path),
              path,
              distanceMeters,
              distanceText: leg?.distance?.text ?? this.formatDistance(distanceMeters),
              durationSeconds,
              durationText: leg?.duration?.text ?? this.formatDuration(durationSeconds),
              isEstimated: false,
            });
          },
        );
      });

      if (result) {
        return result;
      }
    }

    return this.buildEstimatedRoute(origin, destination);
  }

  async renderRouteOnMap(
    map: GMap,
    origin: GeoPointLocation,
    destination: GeoPointLocation,
    encodedPolyline?: string,
  ): Promise<{ markers: GMarker[]; polyline: GPolyline } | null> {
    const maps = await this.load();
    if (!maps) {
      return null;
    }

    this.clearRenderedOverlay();

    const path = encodedPolyline
      ? this.decodePolyline(encodedPolyline)
      : [
          { lat: origin.lat, lng: origin.lng },
          { lat: destination.lat, lng: destination.lng },
        ];

    const originMarker = new maps.Marker({
      position: { lat: origin.lat, lng: origin.lng },
      map,
      title: origin.shortName || origin.address,
      label: { text: 'A', color: '#ffffff', fontWeight: '700' },
    });

    const destinationMarker = new maps.Marker({
      position: { lat: destination.lat, lng: destination.lng },
      map,
      title: destination.shortName || destination.address,
      label: { text: 'B', color: '#ffffff', fontWeight: '700' },
    });

    const polyline = new maps.Polyline({
      path,
      geodesic: true,
      strokeColor: '#0f766e',
      strokeOpacity: 0.92,
      strokeWeight: 5,
      map,
    });

    const bounds = new maps.LatLngBounds();
    for (const point of path) {
      bounds.extend(point);
    }
    bounds.extend({ lat: origin.lat, lng: origin.lng });
    bounds.extend({ lat: destination.lat, lng: destination.lng });
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });

    this.activeRenderedOverlay = {
      markers: [originMarker, destinationMarker],
      polyline,
    };

    return this.activeRenderedOverlay;
  }

  clearRenderedOverlay(): void {
    if (!this.activeRenderedOverlay) {
      return;
    }
    for (const marker of this.activeRenderedOverlay.markers) {
      marker.setMap(null);
    }
    this.activeRenderedOverlay.polyline.setMap(null);
    this.activeRenderedOverlay = null;
  }

  calculateDistanceKm(a: LatLngLiteral, b: LatLngLiteral): number {
    const earthRadiusKm = 6371;
    const dLat = this.degToRad(b.lat - a.lat);
    const dLng = this.degToRad(b.lng - a.lng);
    const sinLat = Math.sin(dLat / 2);
    const sinLng = Math.sin(dLng / 2);

    const haversine =
      sinLat * sinLat + Math.cos(this.degToRad(a.lat)) * Math.cos(this.degToRad(b.lat)) * sinLng * sinLng;

    const c = 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
    return earthRadiusKm * c;
  }

  encodePolyline(points: LatLngLiteral[]): string {
    let encoded = '';
    let prevLat = 0;
    let prevLng = 0;

    for (const point of points) {
      const lat = Math.round(point.lat * 1e5);
      const lng = Math.round(point.lng * 1e5);
      encoded += this.encodeSignedNumber(lat - prevLat);
      encoded += this.encodeSignedNumber(lng - prevLng);
      prevLat = lat;
      prevLng = lng;
    }

    return encoded;
  }

  decodePolyline(encoded: string): LatLngLiteral[] {
    if (!encoded) {
      return [];
    }

    const points: LatLngLiteral[] = [];
    let index = 0;
    let lat = 0;
    let lng = 0;

    while (index < encoded.length) {
      let shift = 0;
      let result = 0;
      let byte: number;

      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);

      const dLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lat += dLat;

      shift = 0;
      result = 0;

      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20 && index < encoded.length);

      const dLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
      lng += dLng;

      points.push({ lat: lat / 1e5, lng: lng / 1e5 });
    }

    return points;
  }

  buildEstimatedRoute(origin: GeoPointLocation, destination: GeoPointLocation): RouteCalculationResult {
    const distanceKm = Math.max(1, this.calculateDistanceKm(origin, destination));
    // Apply a 1.22x road-curvature multiplier for realistic road distance estimates
    const estimatedRoadKm = distanceKm * 1.22;
    const distanceMeters = Math.round(estimatedRoadKm * 1000);
    const durationSeconds = Math.max(300, Math.round((estimatedRoadKm / 65) * 3600));

    const midPoint: LatLngLiteral = {
      lat: (origin.lat + destination.lat) / 2 + (destination.lng - origin.lng) * 0.03,
      lng: (origin.lng + destination.lng) / 2 - (destination.lat - origin.lat) * 0.03,
    };

    const path: LatLngLiteral[] = [
      { lat: origin.lat, lng: origin.lng },
      midPoint,
      { lat: destination.lat, lng: destination.lng },
    ];

    return {
      polyline: this.encodePolyline(path),
      path,
      distanceMeters,
      distanceText: this.formatDistance(distanceMeters),
      durationSeconds,
      durationText: this.formatDuration(durationSeconds),
      isEstimated: true,
    };
  }

  private searchFallbackPlaces(query: string): PlaceSuggestion[] {
    const normalized = query.toLowerCase();
    const matches = FALLBACK_CITIES.filter(
      (city) => city.address.toLowerCase().includes(normalized) || city.shortName.toLowerCase().includes(normalized),
    );

    return matches.map((city) => ({
      placeId: city.placeId ?? `fallback-${city.shortName.toLowerCase()}`,
      description: city.address,
      mainText: city.shortName,
      secondaryText: city.address.replace(`${city.shortName}, `, ''),
      isFallback: true,
    }));
  }

  private encodeSignedNumber(num: number): string {
    let sgnNum = num << 1;
    if (num < 0) {
      sgnNum = ~sgnNum;
    }

    let encoded = '';
    while (sgnNum >= 0x20) {
      encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
      sgnNum >>= 5;
    }
    encoded += String.fromCharCode(sgnNum + 63);
    return encoded;
  }

  private degToRad(deg: number): number {
    return (deg * Math.PI) / 180;
  }

  private extractShortName(address: string): string {
    return address.split(',')[0]?.trim() || address;
  }

  private formatDistance(meters: number): string {
    if (meters < 1000) {
      return `${meters} m`;
    }
    return `${(meters / 1000).toFixed(1)} km`;
  }

  private formatDuration(seconds: number): string {
    const totalMinutes = Math.round(seconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) {
      return `${minutes} min`;
    }
    return minutes > 0 ? `${hours} hr ${minutes} min` : `${hours} hr`;
  }

  private getWindow(): WindowWithGoogleMaps | null {
    return this.document.defaultView as WindowWithGoogleMaps | null;
  }
}
