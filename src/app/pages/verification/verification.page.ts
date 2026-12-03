import { CommonModule } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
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
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  carOutline,
  checkmarkCircleOutline,
  cloudUploadOutline,
  documentTextOutline,
  idCardOutline,
  shieldCheckmarkOutline,
  timeOutline,
  warningOutline,
} from 'ionicons/icons';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import type { VerificationDocumentType } from '../../models/user.model';

@Component({
  selector: 'app-verification',
  templateUrl: './verification.page.html',
  styleUrls: ['./verification.page.scss'],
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
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonItem,
    IonInput,
    IonButton,
    IonIcon,
    IonBadge,
    IonNote,
    IonSpinner,
  ],
})
export class VerificationPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly toastCtrl = inject(ToastController);

  readonly isMockMode = this.authService.isMockMode;
  readonly canDemoApprove = this.authService.isMockMode || !environment.production;
  readonly userProfile = this.authService.userProfile;
  readonly isAuthenticated = this.authService.isAuthenticated;

  readonly documentType = signal<VerificationDocumentType>('driving_license');
  readonly frontFile = signal<File | null>(null);
  readonly backFile = signal<File | null>(null);
  readonly frontPreviewUrl = signal<string | null>(null);
  readonly backPreviewUrl = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly guardReason = signal(false);
  readonly errorMessage = signal<string | null>(null);

  private returnUrl = '/tabs/search-rides';

  readonly verificationStatus = computed(() => this.userProfile()?.verificationStatus ?? 'unverified');

  readonly verificationForm = this.fb.nonNullable.group({
    documentNumber: ['', [Validators.required, Validators.minLength(4)]],
    vehicleMake: [''],
    vehicleModel: [''],
    vehicleColor: [''],
    vehiclePlate: [''],
  });

  constructor() {
    addIcons({
      shieldCheckmarkOutline,
      idCardOutline,
      carOutline,
      cloudUploadOutline,
      checkmarkCircleOutline,
      timeOutline,
      warningOutline,
      documentTextOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const queryParams = this.route.snapshot.queryParamMap;
    this.returnUrl = queryParams.get('returnUrl') ?? '/tabs/search-rides';
    this.guardReason.set(queryParams.get('reason') === 'verification_required');

    const { profile } = await this.authService.waitForAuthState();
    if (profile?.vehicle) {
      this.verificationForm.patchValue({
        vehicleMake: profile.vehicle.make,
        vehicleModel: profile.vehicle.model,
        vehicleColor: profile.vehicle.color,
        vehiclePlate: profile.vehicle.licensePlate,
      });
    }
  }

  ngOnDestroy(): void {
    this.revokePreview(this.frontPreviewUrl());
    this.revokePreview(this.backPreviewUrl());
  }

  onDocumentTypeChange(value: string | undefined): void {
    if (value === 'national_id' || value === 'driving_license') {
      this.documentType.set(value);
    }
  }

  onLoadSampleDocument(): void {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" rx="16" fill="#0f766e"/><text x="24" y="54" fill="#fff" font-family="sans-serif" font-size="20" font-weight="700">RIDEUS DEMO ID</text><text x="24" y="96" fill="#ccfbf1" font-family="sans-serif" font-size="14">VERIFICATION SAMPLE DOCUMENT</text></svg>';
    const file = new File([svg], 'demo-id-front.svg', { type: 'image/svg+xml' });
    this.revokePreview(this.frontPreviewUrl());
    this.frontFile.set(file);
    this.frontPreviewUrl.set(URL.createObjectURL(file));

    if (!this.verificationForm.controls.documentNumber.value.trim()) {
      this.verificationForm.controls.documentNumber.setValue('DL-DEMO-2026');
    }
    if (this.documentType() === 'driving_license') {
      const raw = this.verificationForm.getRawValue();
      this.verificationForm.patchValue({
        vehicleMake: raw.vehicleMake || 'Honda',
        vehicleModel: raw.vehicleModel || 'Civic',
        vehicleColor: raw.vehicleColor || 'Silver',
        vehiclePlate: raw.vehiclePlate || 'DEMO123',
      });
    }
    this.errorMessage.set(null);
  }

  onFileSelected(event: Event, side: 'front' | 'back'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.errorMessage.set('Please upload a valid image file (JPG, PNG, or WebP).');
      return;
    }

    this.errorMessage.set(null);
    const previewUrl = URL.createObjectURL(file);

    if (side === 'front') {
      this.revokePreview(this.frontPreviewUrl());
      this.frontFile.set(file);
      this.frontPreviewUrl.set(previewUrl);
    } else {
      this.revokePreview(this.backPreviewUrl());
      this.backFile.set(file);
      this.backPreviewUrl.set(previewUrl);
    }
  }

  async onSubmitVerification(): Promise<void> {
    if (this.verificationForm.invalid) {
      this.verificationForm.markAllAsTouched();
      return;
    }

    const front = this.frontFile();
    if (!front) {
      this.errorMessage.set('Please upload the front photo of your ID card or driving license.');
      return;
    }

    const raw = this.verificationForm.getRawValue();
    const isDrivingLicense = this.documentType() === 'driving_license';

    if (isDrivingLicense && (!raw.vehicleMake.trim() || !raw.vehicleModel.trim() || !raw.vehiclePlate.trim())) {
      this.errorMessage.set('Please enter your vehicle make, model, and license plate for driver verification.');
      return;
    }

    this.submitting.set(true);
    this.errorMessage.set(null);

    try {
      await this.authService.submitVerification({
        documentType: this.documentType(),
        documentNumber: raw.documentNumber,
        frontFile: front,
        backFile: this.backFile() ?? undefined,
        ...(isDrivingLicense
          ? {
              vehicle: {
                make: raw.vehicleMake.trim(),
                model: raw.vehicleModel.trim(),
                color: raw.vehicleColor.trim() || 'Silver',
                licensePlate: raw.vehiclePlate.trim().toUpperCase(),
              },
            }
          : {}),
      });

      await this.showToast('Documents uploaded! Verification is pending review.', 'success');
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Failed to upload verification documents.');
    } finally {
      this.submitting.set(false);
    }
  }

  async onApproveForDev(): Promise<void> {
    this.submitting.set(true);
    this.errorMessage.set(null);
    try {
      await this.authService.approveVerificationForDev();
      await this.showToast('Account verified! You can now post and book rides.', 'success');
      await this.router.navigateByUrl(this.returnUrl);
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'Could not update verification status.');
    } finally {
      this.submitting.set(false);
    }
  }

  async onContinueToApp(): Promise<void> {
    await this.router.navigateByUrl(this.returnUrl);
  }

  async onGoToAuth(): Promise<void> {
    await this.router.navigate(['/auth'], {
      queryParams: { returnUrl: '/verification' },
    });
  }

  private revokePreview(url: string | null): void {
    if (url) {
      URL.revokeObjectURL(url);
    }
  }

  private async showToast(message: string, color: 'success' | 'warning'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2800,
      position: 'top',
      color,
    });
    await toast.present();
  }
}
