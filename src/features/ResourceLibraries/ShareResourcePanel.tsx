'use client';

import { fileShareUrl } from '@lobechat/utils/fileShare';
import {
  Button,
  copyToClipboard,
  createModal,
  Flexbox,
  Input,
  ModalFooter,
  Skeleton,
  Switch,
  Text,
  toast,
  useModalContext,
} from '@lobehub/ui';
import { CopyIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AsyncError } from '@/components/AsyncError';
import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { useAppOrigin } from '@/hooks/useAppOrigin';
import { useFileShareSettings } from '@/hooks/useFileShareSettings';
import type { PersonalResourceRef } from '@/services/resourcePermission';
import { revalidateResources } from '@/store/file/slices/resource/hooks';
import { resourcePermissionActions, useResourcePermissionStore } from '@/store/resourcePermission';
import { personalSharingKey } from '@/store/resourcePermission/projection';

import { PersonalViewers } from './PersonalViewers';

export const openShareResourcePanel = (resource: PersonalResourceRef, title: string) =>
  createModal({
    content: <ShareResourcePanel resource={resource} />,
    footer: null,
    title,
    width: 'min(92vw, 440px)',
  });

export const ShareResourcePanel = ({ resource }: { resource: PersonalResourceRef }) => {
  const { t } = useTranslation(['fileShare', 'common', 'chat']);
  const { close } = useModalContext();
  const origin = useAppOrigin();
  const isFile = resource.kind === 'file';
  const file = useFileShareSettings(isFile ? resource.id : undefined);
  const sharing = useResourcePermissionStore(
    (s) => s.personalSharingMap[personalSharingKey(resource)],
  );
  const { error, revalidate } = resourcePermissionActions.useFetchPersonalSharing(resource);
  const isConversation = resource.kind === 'conversation';
  const visibility = isConversation
    ? sharing?.conversationShare
    : isFile
      ? file.data
      : sharing?.pageShare;
  const isPublic = visibility?.visibility === 'link';
  const [saving, setSaving] = useState(false);
  const url =
    visibility && (isPublic || (isConversation && !!sharing?.viewers.length)) && origin
      ? isFile
        ? fileShareUrl(origin, visibility.shareId)
        : new URL(
            `/share/${isConversation ? 'conversation' : 'document'}/${encodeURIComponent(visibility.shareId)}`,
            origin,
          ).href
      : undefined;

  if (error && !sharing)
    return <AsyncError error={error} variant={'inline'} onRetry={revalidate} />;
  if (isFile && file.error && !file.data)
    return <AsyncError error={file.error} variant={'inline'} onRetry={file.revalidate} />;
  if (!sharing || (isFile && file.isLoading)) return <Skeleton.Text rows={3} />;

  return (
    <>
      <ModalBody>
        {isConversation && (
          <Text type="secondary">{t('shareModal.snapshotHint', { ns: 'chat' })}</Text>
        )}
        <ModalSection
          heading={t(isPublic ? 'popover.permissionPublic' : 'popover.permissionPrivate')}
        >
          <Flexbox horizontal align={'center'} gap={12} justify={'space-between'}>
            <Text type={'secondary'}>
              {t(isPublic ? 'popover.publicHint' : 'popover.restrictedHint')}
            </Text>
            <Switch
              aria-label={t('popover.permissionLink')}
              checked={isPublic}
              disabled={saving}
              loading={saving}
              onChange={async (checked) => {
                setSaving(true);
                try {
                  const next = checked ? 'link' : 'private';
                  if (resource.kind === 'conversation') {
                    await resourcePermissionActions.setConversationVisibility(resource, next);
                    return;
                  }
                  if (isFile) await file.updateVisibility(next);
                  else await resourcePermissionActions.setPersonalPageVisibility(resource, next);
                  await revalidateResources();
                } catch {
                  toast.error(t('popover.updateError'));
                } finally {
                  setSaving(false);
                }
              }}
            />
          </Flexbox>
          {url && <Input readOnly aria-label={t('popover.copyLink')} value={url} />}
        </ModalSection>
        <PersonalViewers resource={resource} viewers={sharing.viewers} onChange={revalidate} />
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('close', { ns: 'common' })}</Button>
        {url && (
          <Button
            disabled={saving}
            icon={CopyIcon}
            variant="primary"
            onClick={async () => {
              try {
                await copyToClipboard(url);
                toast.success(t('popover.copyLinkSuccess'));
              } catch {
                toast.error(t('operationFailed', { ns: 'common' }));
              }
            }}
          >
            {t('popover.copyLink')}
          </Button>
        )}
      </ModalFooter>
    </>
  );
};
