'use client';

import { isValidDirectoryName } from '@lobechat/utils/directoryName';
import { t } from 'i18next';

import { openRenameModal } from '@/components/RenameModal';

export const openRenameFolderModal = ({
  currentName,
  onSubmit,
}: {
  currentName: string;
  onSubmit: (name: string) => Promise<string | undefined>;
}) =>
  openRenameModal({
    defaultValue: currentName,
    onSave: onSubmit,
    placeholder: t('workingDirectory.newFolderPlaceholder', { ns: 'device' }),
    submitLabel: t('rename', { ns: 'common' }),
    title: t('workingDirectory.drive.renameTitle', { ns: 'device' }),
    validate: (name) =>
      isValidDirectoryName(name, '')
        ? undefined
        : t('workingDirectory.newFolderInvalidName', { ns: 'device' }),
  });
