import { isEvidentiaModelProvider } from 'model-bank/modelProvider';
import { useMemo } from 'react';

import { useBusinessModelListGuard } from '@/business/client/hooks/useBusinessModelListGuard';
import { type EnabledProviderWithModels } from '@/types/aiProvider';
import { filterHiddenModels } from '@/utils/filterHiddenModels';

import { useEnabledChatModels } from './useEnabledChatModels';

/**
 * Enabled chat models from providers offered in Evidentia, subject to the viewer's model policy.
 */
export const useSelectableChatModels = (): EnabledProviderWithModels[] => {
  const enabledList = useEnabledChatModels();
  const { isModelHidden } = useBusinessModelListGuard();

  return useMemo(
    () => filterHiddenModels(enabledList.filter(isEvidentiaModelProvider), isModelHidden),
    [enabledList, isModelHidden],
  );
};
