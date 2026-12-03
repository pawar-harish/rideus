import { Injectable, computed, inject, signal } from '@angular/core';
import {
  Auth,
  type ConfirmationResult,
  RecaptchaVerifier,
  type User,
  authState,
  signInWithPhoneNumber,
  signOut,
} from '@angular/fire/auth';
import { Firestore, doc, docData, getDoc, serverTimestamp, setDoc, updateDoc } from '@angular/fire/firestore';
import { Storage, getDownloadURL, ref, uploadBytes } from '@angular/fire/storage';
import { BehaviorSubject, type Observable, catchError, firstValueFrom, of, shareReplay, switchMap, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import type { ProfileSetupPayload, UserProfile, VehicleInfo, VerificationDocumentType } from '../../models/user.model';
import { DEMO_ACCOUNT_PRESETS, DEMO_OTP_CODE } from '../data/sample-data';

const DEMO_PROFILES_KEY = 'rideus_demo_profiles_v1';
const DEMO_ACTIVE_UID_KEY = 'rideus_demo_active_uid_v1';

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
  private readonly auth = inject(Auth, { optional: true });
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly storage = inject(Storage, { optional: true });

  readonly isMockMode = environment.useMockData;

  private recaptchaVerifier: RecaptchaVerifier | null = null;
  private confirmationResult: ConfirmationResult | null = null;
  private pendingDemoPhone: string | null = null;
  private demoProfiles = new Map<string, UserProfile>();

  private readonly _authReady = signal(false);
  private readonly _firebaseUser = signal<User | null>(null);
  private readonly _userProfile = signal<UserProfile | null>(null);

  private readonly demoUserSubject = new BehaviorSubject<User | null>(null);
  private readonly demoProfileSubject = new BehaviorSubject<UserProfile | null>(null);

  readonly authReady = this._authReady.asReadonly();
  readonly firebaseUser = this._firebaseUser.asReadonly();
  readonly userProfile = this._userProfile.asReadonly();
  readonly isAuthenticated = computed(() => this._firebaseUser() !== null);
  readonly isVerified = computed(() => this._userProfile()?.verificationStatus === 'verified');
  readonly isProfileComplete = computed(() => Boolean(this._userProfile()?.isProfileComplete));

  readonly firebaseUser$: Observable<User | null>;
  readonly userProfile$: Observable<UserProfile | null>;

  constructor() {
    if (this.isMockMode) {
      this.initializeDemoStore();
      this.firebaseUser$ = this.demoUserSubject.asObservable();
      this.userProfile$ = this.demoProfileSubject.asObservable();
    } else {
      const firebaseAuth = this.requireAuth();
      const firestoreDb = this.requireFirestore();

      this.firebaseUser$ = authState(firebaseAuth).pipe(
        tap((user) => {
          this._firebaseUser.set(user);
          if (!user) {
            this._userProfile.set(null);
            this._authReady.set(true);
          }
        }),
        shareReplay({ bufferSize: 1, refCount: true }),
      );

      this.userProfile$ = this.firebaseUser$.pipe(
        switchMap((user) => {
          if (!user) {
            return of(null);
          }
          const userDocRef = doc(firestoreDb, 'users', user.uid);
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

      this.userProfile$.subscribe();
    }
  }

  async waitForAuthState(): Promise<{ user: User | null; profile: UserProfile | null }> {
    if (this.isMockMode) {
      return {
        user: this._firebaseUser(),
        profile: this._userProfile(),
      };
    }

    const user = await firstValueFrom(this.firebaseUser$);
    if (!user) {
      return { user: null, profile: null };
    }

    const existing = this._userProfile();
    if (existing && existing.uid === user.uid) {
      return { user, profile: existing };
    }

    const snap = await getDoc(doc(this.requireFirestore(), 'users', user.uid));
    const profile = snap.exists() ? (snap.data() as UserProfile) : null;
    this._userProfile.set(profile);
    this._authReady.set(true);
    return { user, profile };
  }

  initRecaptcha(containerOrId: string | HTMLElement): RecaptchaVerifier | null {
    if (this.isMockMode) {
      return null;
    }

    this.clearRecaptcha();
    this.recaptchaVerifier = new RecaptchaVerifier(this.requireAuth(), containerOrId, {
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
      throw new Error('Phone number must include country code (e.g. +14155550101).');
    }

    if (this.isMockMode) {
      const digits = formatted.replace(/\D/g, '');
      if (digits.length < 7) {
        throw new Error('Please enter a valid phone number.');
      }
      this.pendingDemoPhone = formatted;
      return;
    }

    const verifier = this.recaptchaVerifier ?? this.initRecaptcha(containerOrId);
    if (!verifier) {
      throw new Error('Could not initialize reCAPTCHA verifier.');
    }
    this.confirmationResult = await signInWithPhoneNumber(this.requireAuth(), formatted, verifier);
  }

  async verifyOtp(code: string): Promise<UserProfile | null> {
    const trimmedCode = code.trim();

    if (this.isMockMode) {
      if (!this.pendingDemoPhone) {
        throw new Error('Please request an OTP verification code first.');
      }
      if (trimmedCode !== DEMO_OTP_CODE) {
        throw new Error(`Invalid OTP code. Enter ${DEMO_OTP_CODE} in demo mode.`);
      }

      const phone = this.pendingDemoPhone;
      let profile = this.findDemoProfileByPhone(phone);

      if (!profile) {
        const uid = `demo-user-${phone.replace(/\D/g, '')}`;
        const now = new Date();
        profile = {
          uid,
          phoneNumber: phone,
          fullName: '',
          email: '',
          isProfileComplete: false,
          isDriverApproved: false,
          verificationStatus: 'unverified',
          rating: 5.0,
          totalRides: 0,
          createdAt: now,
          updatedAt: now,
        };
        this.demoProfiles.set(uid, profile);
        this.persistDemoProfiles();
      }

      this.setActiveDemoSession(profile);
      this.pendingDemoPhone = null;
      return profile;
    }

    if (!this.confirmationResult) {
      throw new Error('Please request an OTP verification code first.');
    }

    const credential = await this.confirmationResult.confirm(trimmedCode);
    const user = credential.user;
    this._firebaseUser.set(user);

    const firestoreDb = this.requireFirestore();
    const userDocRef = doc(firestoreDb, 'users', user.uid);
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
    if (this.isMockMode) {
      const current = this._userProfile();
      const activeUser = this._firebaseUser();
      if (!activeUser || !current) {
        throw new Error('You must be signed in to update your profile.');
      }

      const updated: UserProfile = {
        ...current,
        fullName: payload.fullName.trim(),
        email: payload.email.trim(),
        bio: payload.bio?.trim() ?? '',
        photoUrl: payload.photoUrl ?? current.photoUrl,
        vehicle: payload.vehicle ?? current.vehicle,
        isProfileComplete: true,
        updatedAt: new Date(),
      };

      this.demoProfiles.set(updated.uid, updated);
      this.persistDemoProfiles();
      this.setActiveDemoSession(updated);
      return updated;
    }

    const firebaseAuth = this.requireAuth();
    const firestoreDb = this.requireFirestore();
    const user = this._firebaseUser() ?? firebaseAuth.currentUser;
    if (!user) {
      throw new Error('You must be signed in to update your profile.');
    }

    const userDocRef = doc(firestoreDb, 'users', user.uid);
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
    if (this.isMockMode) {
      const current = this._userProfile();
      if (!current) {
        throw new Error('You must be signed in to submit verification documents.');
      }

      const frontImageUrl = await this.readFilePreview(payload.frontFile);
      const backImageUrl = payload.backFile ? await this.readFilePreview(payload.backFile) : undefined;

      const updated: UserProfile = {
        ...current,
        verificationStatus: 'pending',
        isDriverApproved: false,
        vehicle: payload.vehicle ?? current.vehicle,
        verification: {
          documentType: payload.documentType,
          documentNumber: payload.documentNumber.trim(),
          frontImageUrl,
          ...(backImageUrl ? { backImageUrl } : {}),
          submittedAt: new Date(),
        },
        updatedAt: new Date(),
      };

      this.demoProfiles.set(updated.uid, updated);
      this.persistDemoProfiles();
      this.setActiveDemoSession(updated);
      return updated;
    }

    const firebaseAuth = this.requireAuth();
    const firestoreDb = this.requireFirestore();
    const firebaseStorage = this.requireStorage();
    const user = this._firebaseUser() ?? firebaseAuth.currentUser;
    if (!user) {
      throw new Error('You must be signed in to submit verification documents.');
    }

    const timestamp = Date.now();
    const frontPath = `verifications/${user.uid}/${payload.documentType}-front-${timestamp}`;
    const frontRef = ref(firebaseStorage, frontPath);
    await uploadBytes(frontRef, payload.frontFile);
    const frontImageUrl = await getDownloadURL(frontRef);

    let backImageUrl: string | undefined;
    if (payload.backFile) {
      const backPath = `verifications/${user.uid}/${payload.documentType}-back-${timestamp}`;
      const backRef = ref(firebaseStorage, backPath);
      await uploadBytes(backRef, payload.backFile);
      backImageUrl = await getDownloadURL(backRef);
    }

    const userDocRef = doc(firestoreDb, 'users', user.uid);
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
    if (!this.isMockMode && environment.production) {
      throw new Error('Self-approval is disabled in production.');
    }

    if (this.isMockMode) {
      const current = this._userProfile();
      if (!current) {
        throw new Error('No active user session.');
      }

      const updated: UserProfile = {
        ...current,
        verificationStatus: 'verified',
        isDriverApproved: true,
        verification: current.verification
          ? { ...current.verification, reviewedAt: new Date() }
          : {
              documentType: 'driving_license',
              documentNumber: 'DEMO-DL-0001',
              frontImageUrl: 'assets/shapes.svg',
              submittedAt: new Date(),
              reviewedAt: new Date(),
            },
        updatedAt: new Date(),
      };

      this.demoProfiles.set(updated.uid, updated);
      this.persistDemoProfiles();
      this.setActiveDemoSession(updated);
      return updated;
    }

    const firebaseAuth = this.requireAuth();
    const firestoreDb = this.requireFirestore();
    const user = this._firebaseUser() ?? firebaseAuth.currentUser;
    if (!user) {
      throw new Error('No active user session.');
    }

    const userDocRef = doc(firestoreDb, 'users', user.uid);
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
    if (this.isMockMode) {
      const user = this._firebaseUser();
      return user ? `demo-id-token-${user.uid}` : null;
    }

    const user = this.auth?.currentUser ?? this._firebaseUser();
    if (!user) {
      return null;
    }
    return user.getIdToken();
  }

  async logout(): Promise<void> {
    this.clearRecaptcha();
    this.confirmationResult = null;
    this.pendingDemoPhone = null;

    if (this.isMockMode) {
      this.removeStorageItem(DEMO_ACTIVE_UID_KEY);
      this._firebaseUser.set(null);
      this._userProfile.set(null);
      this.demoUserSubject.next(null);
      this.demoProfileSubject.next(null);
      return;
    }

    await signOut(this.requireAuth());
    this._firebaseUser.set(null);
    this._userProfile.set(null);
  }

  private initializeDemoStore(): void {
    this.demoProfiles.clear();
    for (const preset of DEMO_ACCOUNT_PRESETS) {
      if (preset.profile) {
        this.demoProfiles.set(preset.profile.uid, preset.profile);
      }
    }

    const savedProfilesJson = this.getStorageItem(DEMO_PROFILES_KEY);
    if (savedProfilesJson) {
      try {
        const parsed = JSON.parse(savedProfilesJson) as UserProfile[];
        for (const profile of parsed) {
          this.demoProfiles.set(profile.uid, profile);
        }
      } catch {
        // Ignore corrupted local storage and keep seeded presets
      }
    }

    const activeUid = this.getStorageItem(DEMO_ACTIVE_UID_KEY);
    const activeProfile = activeUid ? (this.demoProfiles.get(activeUid) ?? null) : null;
    if (activeProfile) {
      this.setActiveDemoSession(activeProfile);
    } else {
      this._authReady.set(true);
    }
  }

  private findDemoProfileByPhone(phoneNumber: string): UserProfile | null {
    for (const profile of this.demoProfiles.values()) {
      if (profile.phoneNumber === phoneNumber) {
        return profile;
      }
    }
    return null;
  }

  private setActiveDemoSession(profile: UserProfile): void {
    const demoUser = {
      uid: profile.uid,
      phoneNumber: profile.phoneNumber,
      displayName: profile.fullName,
      email: profile.email,
      getIdToken: async () => `demo-id-token-${profile.uid}`,
    } as unknown as User;

    this._firebaseUser.set(demoUser);
    this._userProfile.set(profile);
    this._authReady.set(true);
    this.demoUserSubject.next(demoUser);
    this.demoProfileSubject.next(profile);
    this.setStorageItem(DEMO_ACTIVE_UID_KEY, profile.uid);
  }

  private persistDemoProfiles(): void {
    this.setStorageItem(DEMO_PROFILES_KEY, JSON.stringify([...this.demoProfiles.values()]));
  }

  private async readFilePreview(file: File): Promise<string> {
    if (typeof FileReader === 'undefined') {
      return 'assets/shapes.svg';
    }
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : 'assets/shapes.svg';
        // Guard localStorage quota by capping huge image data URLs
        resolve(result.length <= 200_000 ? result : 'assets/shapes.svg');
      };
      reader.onerror = () => resolve('assets/shapes.svg');
      reader.readAsDataURL(file);
    });
  }

  private getStorageItem(key: string): string | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }

  private setStorageItem(key: string, value: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, value);
      }
    } catch {
      // Ignore storage quota or SSR errors
    }
  }

  private removeStorageItem(key: string): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private requireAuth(): Auth {
    if (!this.auth) {
      throw new Error('Firebase Auth provider is not configured.');
    }
    return this.auth;
  }

  private requireFirestore(): Firestore {
    if (!this.firestore) {
      throw new Error('Firebase Firestore provider is not configured.');
    }
    return this.firestore;
  }

  private requireStorage(): Storage {
    if (!this.storage) {
      throw new Error('Firebase Storage provider is not configured.');
    }
    return this.storage;
  }
}
