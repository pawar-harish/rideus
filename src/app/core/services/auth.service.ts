import { Injectable, computed, inject, signal } from '@angular/core';
import type { ConfirmationResult, User } from '@angular/fire/auth';
import { Auth, RecaptchaVerifier, authState, signInWithPhoneNumber, signOut } from '@angular/fire/auth';
import { Firestore, doc, docData, getDoc, serverTimestamp, setDoc, updateDoc } from '@angular/fire/firestore';
import { Storage, getDownloadURL, ref, uploadBytes } from '@angular/fire/storage';
import type { Observable } from 'rxjs';
import { catchError, firstValueFrom, of, shareReplay, switchMap, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import type { ProfileSetupPayload, UserProfile, VehicleInfo, VerificationDocumentType } from '../../models/user.model';

export interface SubmitVerificationPayload {
  documentType: VerificationDocumentType;
  documentNumber: string;
  frontFile: File;
  backFile?: File;
  vehicle?: VehicleInfo;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly storage = inject(Storage);

  private recaptchaVerifier: RecaptchaVerifier | null = null;
  private confirmationResult: ConfirmationResult | null = null;

  private readonly _authReady = signal(false);
  private readonly _firebaseUser = signal<User | null>(null);
  private readonly _userProfile = signal<UserProfile | null>(null);

  readonly authReady = this._authReady.asReadonly();
  readonly firebaseUser = this._firebaseUser.asReadonly();
  readonly userProfile = this._userProfile.asReadonly();
  readonly isAuthenticated = computed(() => this._firebaseUser() !== null);
  readonly isVerified = computed(() => this._userProfile()?.verificationStatus === 'verified');
  readonly isProfileComplete = computed(() => Boolean(this._userProfile()?.isProfileComplete));

  readonly firebaseUser$: Observable<User | null> = authState(this.auth).pipe(
    tap((user) => {
      this._firebaseUser.set(user);
      if (!user) {
        this._userProfile.set(null);
        this._authReady.set(true);
      }
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  readonly userProfile$: Observable<UserProfile | null> = this.firebaseUser$.pipe(
    switchMap((user) => {
      if (!user) {
        return of(null);
      }
      const userDocRef = doc(this.firestore, 'users', user.uid);
      return (docData(userDocRef) as Observable<UserProfile | undefined>).pipe(
        switchMap((profile) => of(profile ?? null)),
        catchError(() => of(null)),
      );
    }),
    tap((profile) => {
      this._userProfile.set(profile);
      this._authReady.set(true);
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  constructor() {
    this.userProfile$.subscribe();
  }

  async waitForAuthState(): Promise<{ user: User | null; profile: UserProfile | null }> {
    const user = await firstValueFrom(this.firebaseUser$);
    if (!user) {
      return { user: null, profile: null };
    }

    const existing = this._userProfile();
    if (existing && existing.uid === user.uid) {
      return { user, profile: existing };
    }

    const snap = await getDoc(doc(this.firestore, 'users', user.uid));
    const profile = snap.exists() ? (snap.data() as UserProfile) : null;
    this._userProfile.set(profile);
    this._authReady.set(true);
    return { user, profile };
  }

  initRecaptcha(containerOrId: string | HTMLElement): RecaptchaVerifier {
    this.clearRecaptcha();
    this.recaptchaVerifier = new RecaptchaVerifier(this.auth, containerOrId, {
      size: 'invisible',
    });
    return this.recaptchaVerifier;
  }

  clearRecaptcha(): void {
    if (this.recaptchaVerifier) {
      this.recaptchaVerifier.clear();
      this.recaptchaVerifier = null;
    }
  }

  async sendOtp(phoneNumber: string, containerOrId: string | HTMLElement): Promise<void> {
    const formatted = phoneNumber.trim();
    if (!formatted.startsWith('+')) {
      throw new Error('Phone number must include country code (e.g. +14155551234).');
    }

    const verifier = this.recaptchaVerifier ?? this.initRecaptcha(containerOrId);
    this.confirmationResult = await signInWithPhoneNumber(this.auth, formatted, verifier);
  }

  async verifyOtp(code: string): Promise<UserProfile | null> {
    if (!this.confirmationResult) {
      throw new Error('Please request an OTP verification code first.');
    }

    const credential = await this.confirmationResult.confirm(code.trim());
    const user = credential.user;
    this._firebaseUser.set(user);

    const userDocRef = doc(this.firestore, 'users', user.uid);
    const snap = await getDoc(userDocRef);

    if (snap.exists()) {
      const profile = snap.data() as UserProfile;
      this._userProfile.set(profile);
      return profile;
    }

    const starterProfile: Partial<UserProfile> = {
      uid: user.uid,
      phoneNumber: user.phoneNumber ?? '',
      fullName: '',
      email: '',
      isProfileComplete: false,
      isDriverApproved: false,
      verificationStatus: 'unverified',
      rating: 5.0,
      totalRides: 0,
      createdAt: serverTimestamp() as unknown as Date,
      updatedAt: serverTimestamp() as unknown as Date,
    };

    await setDoc(userDocRef, starterProfile, { merge: true });
    const createdSnap = await getDoc(userDocRef);
    const createdProfile = createdSnap.exists() ? (createdSnap.data() as UserProfile) : null;
    this._userProfile.set(createdProfile);
    return createdProfile;
  }

  async saveProfile(payload: ProfileSetupPayload): Promise<UserProfile> {
    const user = this._firebaseUser() ?? this.auth.currentUser;
    if (!user) {
      throw new Error('You must be signed in to update your profile.');
    }

    const userDocRef = doc(this.firestore, 'users', user.uid);
    const existingSnap = await getDoc(userDocRef);
    const now = serverTimestamp() as unknown as Date;

    const updatePayload: Record<string, unknown> = {
      uid: user.uid,
      phoneNumber: user.phoneNumber ?? this._userProfile()?.phoneNumber ?? '',
      fullName: payload.fullName.trim(),
      email: payload.email.trim(),
      bio: payload.bio?.trim() ?? '',
      isProfileComplete: true,
      updatedAt: now,
    };

    if (payload.photoUrl !== undefined) {
      updatePayload['photoUrl'] = payload.photoUrl;
    }

    if (payload.vehicle) {
      updatePayload['vehicle'] = payload.vehicle;
    }

    if (!existingSnap.exists()) {
      updatePayload['verificationStatus'] = 'unverified';
      updatePayload['isDriverApproved'] = false;
      updatePayload['rating'] = 5.0;
      updatePayload['totalRides'] = 0;
      updatePayload['createdAt'] = now;
    }

    await setDoc(userDocRef, updatePayload, { merge: true });
    const freshSnap = await getDoc(userDocRef);
    const profile = freshSnap.data() as UserProfile;
    this._userProfile.set(profile);
    return profile;
  }

  async submitVerification(payload: SubmitVerificationPayload): Promise<UserProfile> {
    const user = this._firebaseUser() ?? this.auth.currentUser;
    if (!user) {
      throw new Error('You must be signed in to submit verification documents.');
    }

    const timestamp = Date.now();
    const frontPath = `verifications/${user.uid}/${payload.documentType}-front-${timestamp}`;
    const frontRef = ref(this.storage, frontPath);
    await uploadBytes(frontRef, payload.frontFile);
    const frontImageUrl = await getDownloadURL(frontRef);

    let backImageUrl: string | undefined;
    if (payload.backFile) {
      const backPath = `verifications/${user.uid}/${payload.documentType}-back-${timestamp}`;
      const backRef = ref(this.storage, backPath);
      await uploadBytes(backRef, payload.backFile);
      backImageUrl = await getDownloadURL(backRef);
    }

    const userDocRef = doc(this.firestore, 'users', user.uid);
    const verificationPayload: Record<string, unknown> = {
      documentType: payload.documentType,
      documentNumber: payload.documentNumber.trim(),
      frontImageUrl,
      submittedAt: serverTimestamp(),
    };

    if (backImageUrl) {
      verificationPayload['backImageUrl'] = backImageUrl;
    }

    const updateData: Record<string, unknown> = {
      verificationStatus: 'pending',
      isDriverApproved: false,
      verification: verificationPayload,
      updatedAt: serverTimestamp(),
    };

    if (payload.vehicle) {
      updateData['vehicle'] = payload.vehicle;
    }

    await updateDoc(userDocRef, updateData);
    const snap = await getDoc(userDocRef);
    const updated = snap.data() as UserProfile;
    this._userProfile.set(updated);
    return updated;
  }

  async approveVerificationForDev(): Promise<UserProfile> {
    if (environment.production) {
      throw new Error('Self-approval is disabled in production.');
    }

    const user = this._firebaseUser() ?? this.auth.currentUser;
    if (!user) {
      throw new Error('No active user session.');
    }

    const userDocRef = doc(this.firestore, 'users', user.uid);
    await updateDoc(userDocRef, {
      verificationStatus: 'verified',
      isDriverApproved: true,
      'verification.reviewedAt': serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const snap = await getDoc(userDocRef);
    const updated = snap.data() as UserProfile;
    this._userProfile.set(updated);
    return updated;
  }

  async getIdToken(): Promise<string | null> {
    const user = this.auth.currentUser ?? this._firebaseUser();
    if (!user) {
      return null;
    }
    return user.getIdToken();
  }

  async logout(): Promise<void> {
    this.clearRecaptcha();
    this.confirmationResult = null;
    await signOut(this.auth);
    this._firebaseUser.set(null);
    this._userProfile.set(null);
  }
}
