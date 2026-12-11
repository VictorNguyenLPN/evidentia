'use client';

import { fileShareUrl } from '@lobechat/utils/fileShare';
import {
  Button,
  copyToClipboard,
  Flexbox,
  Input,
  Skeleton,
  Switch,
  Text,
  toast,
} from '@lobehub/ui';
import { CopyIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { useAppOrigin } from '@/hooks/useAppOrigin';
import { useFileShareSettings } from '@/hooks/useFileShareSettings';

export const ShareFilePanel = ({ fileId }: { fileId: string }) => {
  const { t } = useTranslation(['fileShare', 'common']);
  const origin = useAppOrigin();
  const { data, error, isLoading, revalidate, updateVisibility } = useFileShareSettings(fileId);
  const [saving, setSaving] = useState(false);
  const url = data?.visibility === 'link' ? fileShareUrl(origin, data.shareId) : undefined;

  if (isLoading) return <Skeleton.Text rows={3} />;
  if (error && !data) return <AsyncError error={error} variant={'inline'} onRetry={revalidate} />;

  return (
    <Flexbox gap={16}>
      <Flexbox horizontal align={'center'} gap={12} justify={'space-between'}>
        <Flexbox gap={4}>
          <Text strong>{t('popover.permissionLink')}</Text>
          <Text type={'secondary'}>{t('popover.linkHint')}</Text>
        </Flexbox>
        <Switch
          aria-label={t('popover.permissionLink')}
          checked={!!url}
          disabled={saving}
          loading={saving}
          onChange={async (checked) => {
            setSaving(true);
            try {
              await updateVisibility(checked ? 'link' : 'private');
            } catch {
              toast.error(t('popover.updateError'));
            } finally {
              setSaving(false);
            }
          }}
        />
      </Flexbox>
      {url && (
        <Flexbox horizontal align={'center'} gap={8} style={{ minWidth: 0 }}>
          <Input
            readOnly
            aria-label={t('popover.copyLink')}
            style={{ flex: 1, minWidth: 0 }}
            value={url}
          />
          <Button
            aria-label={t('popover.copyLink')}
            disabled={saving}
            icon={CopyIcon}
            style={{ flexShrink: 0 }}
            title={t('popover.copyLink')}
            onClick={async () => {
              try {
                await copyToClipboard(url);
                toast.success(t('popover.copyLinkSuccess'));
              } catch {
                toast.error(t('operationFailed', { ns: 'common' }));
              }
            }}
          />
        </Flexbox>
      )}
    </Flexbox>
  );
};
