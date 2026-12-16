import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { ENV } from '@/constants/env';
import { UnauthorizedError } from '@/services/auth';

export type MediaPurpose =
  | 'task'
  | 'checkin'
  | 'checkout'
  | 'return-request'
  | 'delivery'
  | 'general';

export interface LocalImageAsset {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  width?: number;
  height?: number;
}

export interface UploadedMediaItem {
  id: number;
  fileName: string;
  mimeType: string;
  fileSize: number;
  extension: string;
  secureUrl: string;
}

interface UploadMultipleData {
  items?: UploadedMediaItem[];
}

interface ApiResponse<T> {
  success?: boolean;
  data?: T;
  message?: string | string[];
  error?: string;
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

const MAX_IMAGE_DIMENSION = 1280;
const JPEG_COMPRESS_QUALITY = 0.7;

/**
 * Resizes (if larger than MAX_IMAGE_DIMENSION) and compresses an image to JPEG
 * to minimize upload bandwidth and server load.
 */
async function compressImageAsset(asset: LocalImageAsset): Promise<LocalImageAsset> {
  try {
    const context = ImageManipulator.manipulate(asset.uri);

    if (asset.width && asset.height) {
      if (asset.width > MAX_IMAGE_DIMENSION || asset.height > MAX_IMAGE_DIMENSION) {
        if (asset.width >= asset.height) {
          context.resize({ width: MAX_IMAGE_DIMENSION });
        } else {
          context.resize({ height: MAX_IMAGE_DIMENSION });
        }
      }
    } else {
      context.resize({ width: MAX_IMAGE_DIMENSION });
    }

    const imageRef = await context.renderAsync();
    const saved = await imageRef.saveAsync({
      compress: JPEG_COMPRESS_QUALITY,
      format: SaveFormat.JPEG,
    });

    const baseName = (asset.fileName || `photo_${Date.now()}`).replace(/\.[^.]+$/, '');
    return {
      uri: saved.uri,
      fileName: `${baseName}.jpg`,
      mimeType: 'image/jpeg',
      width: saved.width,
      height: saved.height,
    };
  } catch {
    return asset;
  }
}

/**
 * Sends FormData via XMLHttpRequest on native platforms because Expo's WinterCG fetch
 * does not accept React Native's `{ uri, name, type }` FormDataPart objects.
 */
function uploadFormDataWithXhr(
  url: string,
  accessToken: string,
  formData: FormData,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      resolve({ status: xhr.status, body: xhr.responseText });
    };
    xhr.onerror = () => {
      reject(new Error('Không thể kết nối máy chủ khi tải ảnh lên.'));
    };
    xhr.ontimeout = () => {
      reject(new Error('Tải ảnh lên quá thời gian chờ.'));
    };

    xhr.send(formData);
  });
}

/**
 * Uploads 1 to 10 images via POST /media/upload-multiple and returns uploaded media records.
 */
export async function uploadMultipleMedia(
  accessToken: string,
  assets: LocalImageAsset[],
  purpose: MediaPurpose = 'task',
): Promise<UploadedMediaItem[]> {
  if (assets.length === 0) {
    return [];
  }

  const compressedAssets = await Promise.all(assets.map(compressImageAsset));

  const baseUrl = ENV.API_URL.replace(/\/+$/, '');
  const url = `${baseUrl}/media/upload-multiple`;

  const formData = new FormData();
  formData.append('purpose', purpose);

  for (let i = 0; i < compressedAssets.length; i++) {
    const asset = compressedAssets[i];
    const name = asset.fileName || `photo_${Date.now()}_${i}.jpg`;
    const type = asset.mimeType || 'image/jpeg';

    if (Platform.OS === 'web') {
      const blobRes = await fetch(asset.uri);
      const blob = await blobRes.blob();
      formData.append('files', blob, name);
    } else {
      formData.append('files', {
        uri: asset.uri,
        name,
        type,
      } as unknown as Blob);
    }
  }

  let status = 0;
  let payload: ApiResponse<UploadMultipleData | UploadedMediaItem> | null = null;

  if (Platform.OS === 'web') {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      body: formData,
    });
    status = response.status;
    try {
      payload = (await response.json()) as ApiResponse<UploadMultipleData | UploadedMediaItem>;
    } catch {
      payload = null;
    }
  } else {
    const result = await uploadFormDataWithXhr(url, accessToken, formData);
    status = result.status;
    try {
      payload = JSON.parse(result.body) as ApiResponse<UploadMultipleData | UploadedMediaItem>;
    } catch {
      payload = null;
    }
  }

  if (status === 401) {
    throw new UnauthorizedError();
  }

  if (status < 200 || status >= 300 || !payload?.success || !payload.data) {
    throw new Error(
      extractErrorMessage(payload, 'Không thể tải ảnh lên máy chủ.'),
    );
  }

  const data = payload.data;
  if ('items' in data && Array.isArray(data.items)) {
    return data.items;
  }
  if ('id' in data && typeof data.id === 'number') {
    return [data];
  }

  throw new Error('Phản hồi tải ảnh không hợp lệ.');
}
