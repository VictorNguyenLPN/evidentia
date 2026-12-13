'use client';

import { t } from 'i18next';

import { openRenameModal } from '@/components/RenameModal';

export const openRenameBranchModal = ({
  currentName,
  onSubmit,
}: {
  currentName: string;
  onSubmit: (name: string) => Promise<string | undefined>;
}) =>
  openRenameModal({
    defaultValue: currentName,
    onSave: onSubmit,
    placeholder: t('workingDirectory.newBranchPlaceholder', { ns: 'device' }),
    submitLabel: t('workingDirectory.renameBranchAction', { ns: 'device' }),
    title: t('workingDirectory.renameBranchTitle', { ns: 'device' }),
  });
