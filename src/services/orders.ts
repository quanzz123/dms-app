import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';
import { ApiResponse, CreatedOrderData, CreateOrderPayload } from '@/types';

function extractErrorMessage<T>(payload: ApiResponse<T> | null, fallback: string): string {
  if (!payload) {
    return fallback;
  }
  if (payload.error && typeof payload.error === 'object') {
    const reason = payload.error.detail?.reason;
    const msg = payload.error.message;
    const code = payload.error.code;
    if (typeof reason === 'string' && reason.trim().length > 0) {
      return msg ? `${msg}: ${reason}` : reason;
    }
    if (typeof msg === 'string' && msg.trim().length > 0) {
      return code ? `${msg} (${code})` : msg;
    }
    if (typeof code === 'string' && code.trim().length > 0) {
      return code;
    }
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
 * Creates a draft sales order on POS via POST /orders.
 */
export async function createOrder(
  accessToken: string,
  body: CreateOrderPayload,
): Promise<CreatedOrderData> {
  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/orders`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (response.status === 401) {
    throw new UnauthorizedError();
  }

  let payload: ApiResponse<CreatedOrderData> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<CreatedOrderData>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || !payload.data) {
    throw new Error(extractErrorMessage(payload, 'Không thể tạo đơn hàng.'));
  }

  return payload.data;
}
