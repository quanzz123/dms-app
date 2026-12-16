export type AppRole = 'sale' | 'driver';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ChangePasswordResult {
  accessToken: string;
}

export interface AuthSession {
  accessToken: string;
  role: AppRole;
}

export interface UserProfile {
  id: number;
  posUserId: number | null;
  role: AppRole | string;
  fullName: string;
  phoneNumber: string | null;
  email: string;
  status: string;
  lastLoginAt: string | null;
  hasPassword: boolean;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  version: number;
}
