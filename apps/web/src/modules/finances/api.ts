import { FINANCE_SETTINGS_ID, type FinanceSettings } from '@homy/core';
import { useCollection, useCollectionMutations } from '../../workspace/collections';
import { useWorkspace } from '../../workspace/WorkspaceContext';

export const useTransactions = () => useCollection('transactions');
export const useTransactionMutations = () => useCollectionMutations('transactions');
export const useBudgets = () => useCollection('budgets');
export const useBills = () => useCollection('bills');
export const useBillMutations = () => useCollectionMutations('bills');

/** The home's split percentages ({} until someone sets them, which means an even split). */
export function useShares(): Record<string, number> {
  const settings = useCollection('settings').data?.find((s) => s.id === FINANCE_SETTINGS_ID);
  return settings?.shares ?? {};
}

/** Budgets and settings use fixed ids (the category, "finances"), so they're upserted. */
export function useFinanceWrites() {
  const { store } = useWorkspace();
  return {
    async setBudget(category: string, limitCents: number | null, exists: boolean) {
      if (limitCents === null) return store.remove('budgets', category);
      if (exists) return store.update('budgets', category, { limitCents });
      return store.create('budgets', category, { category: category as never, limitCents });
    },
    async setShares(shares: FinanceSettings['shares'], exists: boolean) {
      if (exists) return store.update('settings', FINANCE_SETTINGS_ID, { shares });
      return store.create('settings', FINANCE_SETTINGS_ID, { shares });
    },
  };
}
