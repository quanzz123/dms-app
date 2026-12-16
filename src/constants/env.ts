/**
 * Public environment variables exposed to the Expo client bundle.
 * Values must use the EXPO_PUBLIC_ prefix in `.env`.
 */
export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'https://dms-api.wowup.asia',
} as const;
