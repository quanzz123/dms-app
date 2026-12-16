import { ENV } from '@/constants/env';
import {
  ApiResponse,
  AuthSession,
  ChangePasswordPayload,
  ChangePasswordResult,
  LoginPayload,
  UserProfile,
} from '@/types';

export class UnauthorizedError extends Error {
  constructor(message = 'Phiên đăng nhập đã hết hạn.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

function getBaseUrl(): string {
  return ENV.API_URL.replace(/\/+$/, '');
}

function extractErrorMessage<T>(payload: ApiResponse<T> | null, fallback: string): string {
  if (!payload) {
    return fallback;
  }
  if (Array.isArray(payload.message) && payload.message.length > 0) {
    return payload.message.join('\n');
  }
  if (typeof payload.message === 'string' && payload.message.trim().length > 0) {
    return payload.message;
  }
  if (typeof payload.error === 'string' && payload.error.trim().length > 0) {
    return payload.error;
  }
  return fallback;
}

/**
 * Authenticates a sale or driver user against POST /auth/app/login.
 */
export async function loginApp({ email, password }: LoginPayload): Promise<AuthSession> {
  const url = `${getBaseUrl()}/auth/app/login`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      email: email.trim(),
      password,
    }),
  });

  let payload: ApiResponse<{ accessToken?: string; role?: string }> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<{ accessToken?: string; role?: string }>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.accessToken) {
    throw new Error(
      extractErrorMessage(
        payload,
        'Đăng nhập thất bại. Vui lòng kiểm tra lại email và mật khẩu.',
      ),
    );
  }

  const role = payload.data.role;
  if (role !== 'sale' && role !== 'driver') {
    throw new Error('Tài khoản này không có quyền đăng nhập ứng dụng Sale / Giao hàng.');
  }

  return {
    accessToken: payload.data.accessToken,
    role,
  };
}

/**
 * Fetches the authenticated user's profile from GET /users/me.
 */
export async function fetchCurrentUser(accessToken: string): Promise<UserProfile> {
  const url = `${getBaseUrl()}/users/me`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<UserProfile> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<UserProfile>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải thông tin tài khoản.'),
    );
  }

  return payload.data;
}

/**
 * Notifies the server to invalidate the current session via POST /auth/logout.
 */
export async function logoutApp(accessToken: string): Promise<void> {
  const url = `${getBaseUrl()}/auth/logout`;

  await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
}

/**
 * Changes the authenticated user's password via POST /auth/change-password.
 */
export async function changePassword(
  accessToken: string,
  { currentPassword, newPassword }: ChangePasswordPayload,
): Promise<ChangePasswordResult> {
  const url = `${getBaseUrl()}/auth/change-password`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      currentPassword,
      newPassword,
    }),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<ChangePasswordResult> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<ChangePasswordResult>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data?.accessToken) {
    throw new Error(extractErrorMessage(payload, 'Không thể đổi mật khẩu.'));
  }

  return payload.data;
}
