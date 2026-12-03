import { TestBed } from '@angular/core/testing';

import { DEMO_OTP_CODE } from '../data/sample-data';

import { AuthService } from './auth.service';

describe('AuthService (Demo Flow)', () => {
  let service: AuthService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(AuthService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should sign in a preset verified dummy phone account with OTP 123456', async () => {
    await service.sendOtp('+14155550101', 'recaptcha-container');
    const profile = await service.verifyOtp(DEMO_OTP_CODE);

    expect(profile?.fullName).toBe('Sarah Jenkins');
    expect(profile?.verificationStatus).toBe('verified');
    expect(service.isAuthenticated()).toBe(true);
    expect(service.isVerified()).toBe(true);
  });

  it('should reject an incorrect dummy OTP code', async () => {
    await service.sendOtp('+14155550101', 'recaptcha-container');
    await expect(service.verifyOtp('999999')).rejects.toThrow(/Invalid OTP code/);
  });

  it('should walk a new phone number through profile setup and verification approval', async () => {
    await service.sendOtp('+14155559999', 'recaptcha-container');
    const initial = await service.verifyOtp(DEMO_OTP_CODE);

    expect(initial?.isProfileComplete).toBe(false);
    expect(service.isVerified()).toBe(false);

    const savedProfile = await service.saveProfile({
      fullName: 'Jordan Taylor',
      email: 'jordan@rideus.app',
      bio: 'Weekend commuter',
    });

    expect(savedProfile.isProfileComplete).toBe(true);
    expect(savedProfile.fullName).toBe('Jordan Taylor');

    const sampleFile = new File(['demo'], 'license.png', { type: 'image/png' });
    const pendingProfile = await service.submitVerification({
      documentType: 'driving_license',
      documentNumber: 'DL-2026-88',
      frontFile: sampleFile,
      vehicle: {
        make: 'Mazda',
        model: '3',
        color: 'Red',
        licensePlate: '5MZD321',
      },
    });

    expect(pendingProfile.verificationStatus).toBe('pending');
    expect(service.isVerified()).toBe(false);

    const verifiedProfile = await service.approveVerificationForDev();
    expect(verifiedProfile.verificationStatus).toBe('verified');
    expect(service.isVerified()).toBe(true);
  });
});
