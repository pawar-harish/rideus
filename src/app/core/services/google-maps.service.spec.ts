import { TestBed } from '@angular/core/testing';

import { GoogleMapsService } from './google-maps.service';

describe('GoogleMapsService', () => {
  let service: GoogleMapsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(GoogleMapsService);
  });

  it('should encode and decode polylines accurately', () => {
    const points = [
      { lat: 37.7749, lng: -122.4194 },
      { lat: 37.5485, lng: -122.059 },
      { lat: 37.3382, lng: -121.8863 },
    ];

    const encoded = service.encodePolyline(points);
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = service.decodePolyline(encoded);
    expect(decoded.length).toBe(points.length);
    for (let i = 0; i < points.length; i++) {
      expect(decoded[i].lat).toBeCloseTo(points[i].lat, 4);
      expect(decoded[i].lng).toBeCloseTo(points[i].lng, 4);
    }
  });

  it('should compute realistic Haversine distance between San Francisco and San Jose', () => {
    const km = service.calculateDistanceKm({ lat: 37.7749, lng: -122.4194 }, { lat: 37.3382, lng: -121.8863 });
    expect(km).toBeGreaterThan(60);
    expect(km).toBeLessThan(80);
  });

  it('should return fallback place suggestions when API key is not configured', async () => {
    const suggestions = await service.searchPlaces('San');
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.some((s) => s.mainText === 'San Francisco')).toBe(true);
  });

  it('should build an estimated route with encoded polyline and duration', () => {
    const route = service.buildEstimatedRoute(
      {
        address: 'San Francisco, CA, USA',
        shortName: 'San Francisco',
        lat: 37.7749,
        lng: -122.4194,
      },
      {
        address: 'San Jose, CA, USA',
        shortName: 'San Jose',
        lat: 37.3382,
        lng: -121.8863,
      },
    );

    expect(route.isEstimated).toBe(true);
    expect(route.distanceMeters).toBeGreaterThan(60000);
    expect(route.durationSeconds).toBeGreaterThan(1800);
    expect(route.polyline.length).toBeGreaterThan(0);
    expect(route.path.length).toBe(3);
  });
});
