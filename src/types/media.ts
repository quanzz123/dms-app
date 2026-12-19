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

export interface UploadMultipleData {
  items?: UploadedMediaItem[];
}
