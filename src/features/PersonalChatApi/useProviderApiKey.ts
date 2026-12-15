import { useRef, useState } from 'react';

import type { PersonalChatProvider } from '@/const/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

export const useProviderApiKey = (provider: PersonalChatProvider) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const pending = useRef<Promise<unknown> | undefined>(undefined);

  const save = async () => {
    if (pending.current) return pending.current;
    const key = draft.trim();
    if (!key) return;
    setSaving(true);
    setError(undefined);
    pending.current = personalChatApiActions.saveApiKey({ apiKey: key, provider });
    try {
      await pending.current;
      setDraft((value) => (value.trim() === key ? '' : value));
    } catch (cause) {
      setError(cause);
      throw cause;
    } finally {
      pending.current = undefined;
      setSaving(false);
    }
  };

  return { draft, error, save, saving, setDraft };
};
