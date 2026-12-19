import { create } from 'zustand';

import { PriceBookItem, ProductItem } from '@/types';

export interface OrderDraftLine {
  product: ProductItem;
  quantity: number;
}

export interface OrderDraft {
  customerId: string;
  customerName?: string;
  customerCode?: string;
  debt?: number;
  items: OrderDraftLine[];
  priceBook: PriceBookItem | null;
  updatedAt: number;
}

interface OrderDraftState {
  draftsByCustomer: Record<string, OrderDraft>;
  saveDraft: (
    customerId: string,
    draft: {
      customerName?: string;
      customerCode?: string;
      debt?: number;
      items: OrderDraftLine[];
      priceBook: PriceBookItem | null;
    },
  ) => void;
  clearDraft: (customerId: string) => void;
  clearAllDrafts: () => void;
}

/**
 * Zustand store for persisting in-progress order drafts per customer across screens.
 */
export const useOrderDraftStore = create<OrderDraftState>((set) => ({
  draftsByCustomer: {},

  saveDraft: (customerId, draft) =>
    set((state) => ({
      draftsByCustomer: {
        ...state.draftsByCustomer,
        [customerId]: {
          customerId,
          customerName: draft.customerName,
          customerCode: draft.customerCode,
          debt: draft.debt,
          items: draft.items,
          priceBook: draft.priceBook,
          updatedAt: Date.now(),
        },
      },
    })),

  clearDraft: (customerId) =>
    set((state) => {
      if (!(customerId in state.draftsByCustomer)) {
        return state;
      }
      const next = { ...state.draftsByCustomer };
      delete next[customerId];
      return { draftsByCustomer: next };
    }),

  clearAllDrafts: () => set({ draftsByCustomer: {} }),
}));
