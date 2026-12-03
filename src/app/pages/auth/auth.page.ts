import { CommonModule } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonBackButton,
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
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowForwardOutline,
  carSportOutline,
  checkmarkCircleOutline,
  flashOutline,
  keyOutline,
  logOutOutline,
  personOutline,
  phonePortraitOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';

import { DEMO_ACCOUNT_PRESETS, DEMO_OTP_CODE, type DemoAccountPreset } from '../../core/data/sample-data';
import { AuthService } from '../../core/services/auth.service';
import type { ProfileSetupPayload } from '../../models/user.model';

type AuthStep = 'phone' | 'otp' | 'profile';

@Component({
  selector: 'app-auth',
  templateUrl: './auth.page.html',
  styleUrls: ['./auth.page.scss'],
  imports: [
    CommonModule,
    ReactiveFormsModule,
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
    IonItem,
    IonLabel,
    IonList,
    IonInput,
    IonTextarea,
    IonSelect,
    IonSelectOption,
    IonToggle,
    IonButton,
    IonIcon,
    IonSpinner,
    IonNote,
    IonBadge,
  ],
})
export class AuthPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastCtrl = inject(ToastController);

  readonly step = signal<AuthStep>('phone');
  readonly loading = signal(false);
  readonly includeVehicle = signal(false);
  readonly fullPhone = signal('');
  readonly errorMessage = signal<string | null>(null);

  readonly userProfile = this.authService.userProfile;
  readonly isAuthenticated = this.authService.isAuthenticated;
  readonly isMockMode = this.authService.isMockMode;
  readonly demoPresets = DEMO_ACCOUNT_PRESETS;
  readonly demoOtpCode = DEMO_OTP_CODE;

  private returnUrl = '/tabs/search-rides';

  readonly phoneForm = this.fb.nonNullable.group({
    countryCode: ['+1', Validators.required],
    phoneNumber: ['', [Validators.required, Validators.pattern(/^[0-9]{6,14}$/)]],
  });

  readonly otpForm = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.pattern(/^[0-9]{6}$/)]],
  });

  readonly profileForm = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    bio: [''],
    vehicleMake: [''],
    vehicleModel: [''],
    vehicleColor: [''],
    vehiclePlate: [''],
  });

  constructor() {
    addIcons({
      phonePortraitOutline,
      keyOutline,
      personOutline,
      carSportOutline,
      shieldCheckmarkOutline,
      checkmarkCircleOutline,
      arrowForwardOutline,
      logOutOutline,
      flashOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const queryReturnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (queryReturnUrl) {
      this.returnUrl = queryReturnUrl;
    }

    const requestedStep = this.route.snapshot.queryParamMap.get('step');
    const { user, profile } = await this.authService.waitForAuthState();

    if (user && (requestedStep === 'profile' || !profile?.isProfileComplete)) {
      this.prefillProfileForm();
      this.step.set('profile');
    } else if (user && profile?.isProfileComplete) {
      this.prefillProfileForm();
    }
  }

  ngOnDestroy(): void {
    this.authService.clearRecaptcha();
  }

  async onSendOtp(): Promise<void> {
    if (this.phoneForm.invalid) {
      this.phoneForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const { countryCode, phoneNumber } = this.phoneForm.getRawValue();
      const sanitizedNumber = phoneNumber.replace(/\D/g, '');
      const e164 = `${countryCode}${sanitizedNumber}`;
      this.fullPhone.set(e164);

      await this.authService.sendOtp(e164, 'recaptcha-container');
      this.step.set('otp');
      await this.showToast(`Verification code sent to ${e164}`, 'success');
    } catch (error) {
      this.errorMessage.set(this.extractError(error, 'Failed to send verification code.'));
    } finally {
      this.loading.set(false);
    }
  }

  async onVerifyOtp(): Promise<void> {
    if (this.otpForm.invalid) {
      this.otpForm.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const { code } = this.otpForm.getRawValue();
      const profile = await this.authService.verifyOtp(code);
      await this.showToast('Phone number verified!', 'success');

      if (profile?.isProfileComplete) {
        await this.navigateAfterAuth(profile.verificationStatus === 'verified');
      } else {
        this.prefillProfileForm();
        this.step.set('profile');
      }
    } catch (error) {
      this.errorMessage.set(this.extractError(error, 'Invalid or expired OTP code.'));
    } finally {
      this.loading.set(false);
    }
  }

  async onSaveProfile(): Promise<void> {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      return;
    }

    const raw = this.profileForm.getRawValue();
    if (this.includeVehicle()) {
      if (!raw.vehicleMake.trim() || !raw.vehicleModel.trim() || !raw.vehiclePlate.trim()) {
        this.errorMessage.set('Please complete make, model, and license plate for your vehicle.');
        return;
      }
    }

    this.loading.set(true);
    this.errorMessage.set(null);

    try {
      const payload: ProfileSetupPayload = {
        fullName: raw.fullName,
        email: raw.email,
        bio: raw.bio,
        ...(this.includeVehicle()
          ? {
              vehicle: {
                make: raw.vehicleMake.trim(),
                model: raw.vehicleModel.trim(),
                color: raw.vehicleColor.trim() || 'Silver',
                licensePlate: raw.vehiclePlate.trim().toUpperCase(),
              },
            }
          : {}),
      };

      const saved = await this.authService.saveProfile(payload);
      await this.showToast('Profile saved successfully!', 'success');
      await this.navigateAfterAuth(saved.verificationStatus === 'verified');
    } catch (error) {
      this.errorMessage.set(this.extractError(error, 'Could not save your profile.'));
    } finally {
      this.loading.set(false);
    }
  }

  onToggleVehicle(checked: boolean): void {
    this.includeVehicle.set(checked);
  }

  async onSelectDemoAccount(preset: DemoAccountPreset): Promise<void> {
    this.phoneForm.patchValue({
      countryCode: preset.countryCode,
      phoneNumber: preset.localNumber,
    });
    await this.onSendOtp();
  }

  onFillDemoOtp(): void {
    this.otpForm.controls.code.setValue(this.demoOtpCode);
  }

  onEditPhone(): void {
    this.errorMessage.set(null);
    this.otpForm.reset();
    this.step.set('phone');
  }

  onEnterProfileEdit(): void {
    this.prefillProfileForm();
    this.step.set('profile');
  }

  async onGoToVerification(): Promise<void> {
    await this.router.navigate(['/verification'], {
      queryParams: { returnUrl: this.returnUrl },
    });
  }

  async onLogout(): Promise<void> {
    await this.authService.logout();
    this.step.set('phone');
    this.otpForm.reset();
    await this.showToast('Signed out of RideUs.', 'medium');
  }

  private prefillProfileForm(): void {
    const profile = this.userProfile();
    if (!profile) {
      return;
    }
    this.profileForm.patchValue({
      fullName: profile.fullName ?? '',
      email: profile.email ?? '',
      bio: profile.bio ?? '',
      vehicleMake: profile.vehicle?.make ?? '',
      vehicleModel: profile.vehicle?.model ?? '',
      vehicleColor: profile.vehicle?.color ?? '',
      vehiclePlate: profile.vehicle?.licensePlate ?? '',
    });
    if (profile.vehicle) {
      this.includeVehicle.set(true);
    }
  }

  private async navigateAfterAuth(isVerified: boolean): Promise<void> {
    if (!isVerified) {
      await this.router.navigate(['/verification'], {
        queryParams: { returnUrl: this.returnUrl },
      });
      return;
    }
    await this.router.navigateByUrl(this.returnUrl);
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'medium'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2800,
      position: 'top',
      color,
    });
    await toast.present();
  }

  private extractError(error: unknown, fallback: string): string {
    if (error instanceof Error && error.message) {
      return error.message;
    }
    return fallback;
  }
}
