import type { Timestamp } from '@angular/fire/firestore';

export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export type VerificationDocumentType = 'national_id' | 'driving_license';

export interface VehicleInfo {
  make: string;
  model: string;
  color: string;
  licensePlate: string;
  year?: number;
}

export interface VerificationDocument {
  documentType: VerificationDocumentType;
  documentNumber: string;
  frontImageUrl: string;
  backImageUrl?: string;
  submittedAt: Timestamp | Date;
  reviewedAt?: Timestamp | Date;
  rejectionReason?: string;
}

export interface UserProfile {
  uid: string;
  phoneNumber: string;
  fullName: string;
  email: string;
  photoUrl?: string;
  bio?: string;
  isProfileComplete: boolean;
  isDriverApproved: boolean;
  verificationStatus: VerificationStatus;
  verification?: VerificationDocument;
  vehicle?: VehicleInfo;
  rating: number;
  totalRides: number;
  createdAt: Timestamp | Date;
  updatedAt: Timestamp | Date;
}

export interface ProfileSetupPayload {
  fullName: string;
  email: string;
  bio?: string;
  photoUrl?: string;
  vehicle?: VehicleInfo;
}
