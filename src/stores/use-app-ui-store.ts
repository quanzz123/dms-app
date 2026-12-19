import { create } from 'zustand';

interface AppUiState {
  locationEnabled: boolean;
  setLocationEnabled: (enabled: boolean) => void;
  globalToast: string | null;
  showGlobalToast: (message: string) => void;
  clearGlobalToast: () => void;
}

/**
 * Zustand store for shared client-side UI state (device status, transient toasts).
 */
export const useAppUiStore = create<AppUiState>((set) => ({
  locationEnabled: false,
  setLocationEnabled: (enabled) => set({ locationEnabled: enabled }),
  globalToast: null,
  showGlobalToast: (message) => set({ globalToast: message }),
  clearGlobalToast: () => set({ globalToast: null }),
}));
