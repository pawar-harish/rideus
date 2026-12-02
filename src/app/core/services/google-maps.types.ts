export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface PlaceSuggestion {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  isFallback?: boolean;
}

export interface RouteCalculationResult {
  polyline: string;
  path: LatLngLiteral[];
  distanceMeters: number;
  distanceText: string;
  durationSeconds: number;
  durationText: string;
  isEstimated: boolean;
}

export interface GMapOptions {
  center: LatLngLiteral;
  zoom: number;
  disableDefaultUI?: boolean;
  zoomControl?: boolean;
  mapTypeControl?: boolean;
  streetViewControl?: boolean;
  fullscreenControl?: boolean;
  styles?: unknown[];
}

export interface GLatLng {
  lat(): number;
  lng(): number;
}

export interface GLatLngBounds {
  extend(latLng: LatLngLiteral | GLatLng): void;
}

export interface GMap {
  setCenter(latLng: LatLngLiteral): void;
  setZoom(zoom: number): void;
  fitBounds(
    bounds: GLatLngBounds,
    padding?: number | { top: number; right: number; bottom: number; left: number },
  ): void;
}

export interface GMarker {
  setMap(map: GMap | null): void;
}

export interface GPolyline {
  setMap(map: GMap | null): void;
}

export interface GoogleMapsNamespace {
  Map: new (el: HTMLElement, opts: GMapOptions) => GMap;
  LatLngBounds: new () => GLatLngBounds;
  Marker: new (opts: {
    position: LatLngLiteral;
    map: GMap;
    title?: string;
    label?: string | { text: string; color?: string; fontWeight?: string };
  }) => GMarker;
  Polyline: new (opts: {
    path: LatLngLiteral[];
    geodesic?: boolean;
    strokeColor?: string;
    strokeOpacity?: number;
    strokeWeight?: number;
    map?: GMap;
  }) => GPolyline;
  DirectionsService: new () => {
    route(
      request: {
        origin: LatLngLiteral | { placeId: string };
        destination: LatLngLiteral | { placeId: string };
        travelMode: string;
      },
      callback: (
        result: {
          routes: {
            overview_polyline: string | { points: string };
            overview_path?: GLatLng[];
            legs: {
              distance?: { value: number; text: string };
              duration?: { value: number; text: string };
            }[];
          }[];
        } | null,
        status: string,
      ) => void,
    ): void;
  };
  TravelMode: {
    DRIVING: string;
  };
  Geocoder: new () => {
    geocode(
      request: { address?: string; placeId?: string; location?: LatLngLiteral },
      callback: (
        results:
          | {
              formatted_address: string;
              place_id: string;
              geometry: { location: GLatLng };
              address_components?: { long_name: string; short_name: string; types: string[] }[];
            }[]
          | null,
        status: string,
      ) => void,
    ): void;
  };
  places?: {
    AutocompleteService: new () => {
      getPlacePredictions(
        request: { input: string },
        callback: (
          predictions:
            | {
                place_id: string;
                description: string;
                structured_formatting?: {
                  main_text: string;
                  secondary_text: string;
                };
              }[]
            | null,
          status: string,
        ) => void,
      ): void;
    };
    PlacesService: new (attrContainer: HTMLElement | GMap) => {
      getDetails(
        request: { placeId: string; fields: string[] },
        callback: (
          place: {
            place_id?: string;
            name?: string;
            formatted_address?: string;
            geometry?: { location: GLatLng };
          } | null,
          status: string,
        ) => void,
      ): void;
    };
  };
}

export interface WindowWithGoogleMaps extends Window {
  google?: {
    maps?: GoogleMapsNamespace;
  };
  __rideusGoogleMapsReady?: () => void;
}
