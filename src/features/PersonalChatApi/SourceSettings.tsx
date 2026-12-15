import { Flexbox, Segmented, Spin, Text } from '@lobehub/ui';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { AsyncError } from '@/components/AsyncError';
import {
  type ChatApiSource,
  PERSONAL_CHAT_PROVIDERS,
  PERSONAL_PROVIDERS_PATH,
} from '@/const/personalChatApi';
import { personalChatApiActions } from '@/store/personalChatApi/store';

import { TaskModels } from './TaskModels';
import { usePersonalChatApi } from './usePersonalChatApi';

export const SourceSettings = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation('setting');
  const { data, error, revalidate } = usePersonalChatApi();
  const [pendingSource, setPendingSource] = useState<ChatApiSource>();
  const [saveError, setSaveError] = useState<unknown>();
  if (error && !data) return <AsyncError error={error} onRetry={revalidate} />;
  if (!data) return <Spin />;

  const source = pendingSource ?? data.source;
  const configured = new Set(
    data.connections.filter(({ hasApiKey }) => hasApiKey).map(({ provider }) => provider),
  );
  const missing = Array.from(
    new Set(
      [data.selection, ...Object.values(data.taskModels ?? {})].flatMap((choice) =>
        choice && !configured.has(choice.provider) ? [choice.provider] : [],
      ),
    ),
  );
  const needsKey = source === 'personal' && (missing.length > 0 || !configured.size);
  const changeSource = async (source: ChatApiSource) => {
    setSaveError(undefined);
    if (source === data.source) return;

    setPendingSource(source);
    try {
      await personalChatApiActions.setSource({ source });
    } catch (cause) {
      setSaveError(cause);
    } finally {
      setPendingSource(undefined);
    }
  };

  return (
    <>
      <Flexbox gap={12}>
        <Segmented<ChatApiSource>
          block
          disabled={!!pendingSource}
          label={t('personalChatApi.source')}
          value={source}
          options={[
            { label: t('personalChatApi.system'), value: 'system' },
            { label: t('personalChatApi.personal'), value: 'personal' },
          ]}
          onChange={(source) => void changeSource(source)}
        />
        {needsKey && (
          <Text role="status" type="warning">
            {missing.length
              ? t('personalChatApi.missingKeys', {
                  providers: missing.map((id) => PERSONAL_CHAT_PROVIDERS[id]).join(', '),
                })
              : t('personalChatApi.keyRequired')}{' '}
            <Link to={`${PERSONAL_PROVIDERS_PATH}/${missing.length === 1 ? missing[0] : 'all'}`}>
              {t('personalChatApi.setupKey')}
            </Link>
          </Text>
        )}
        {!!saveError && <AsyncError error={saveError} />}
      </Flexbox>
      {source === 'personal' ? <TaskModels disabled={!!pendingSource} settings={data} /> : children}
    </>
  );
};
