'use client';

import { t } from 'i18next';

import { openRenameModal } from '@/components/RenameModal';

interface RenameAutomationOptions {
  currentName: string;
  fallback: string;
  onSubmit: (name: string | null) => Promise<string | undefined>;
  title?: string;
}

/** Clearing the display name restores the automation or webhook's fallback. */
export const openRenameAutomationModal = ({
  currentName,
  fallback,
  onSubmit,
  title,
}: RenameAutomationOptions) =>
  openRenameModal({
    allowEmpty: true,
    defaultValue: currentName,
    description: t('automations.rename.hint', { fallback, ns: 'setting' }),
    maxLength: 100,
    onSave: (name) => onSubmit(name || null),
    placeholder: fallback,
    submitLabel: t('automations.rename.ok', { ns: 'setting' }),
    title: title ?? t('automations.rename.title', { ns: 'setting' }),
  });
