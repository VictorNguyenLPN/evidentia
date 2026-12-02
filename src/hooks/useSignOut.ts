import { useCallback } from 'react';

import { useUserStore } from '@/store/user';

export const useSignOut = () => {
  const signOut = useUserStore((s) => s.logout);

  return useCallback(async () => {
    signOut();
  }, [signOut]);
};
