'use client';

import {
  Button,
  createModal,
  Flexbox,
  Input,
  ModalFooter,
  type ModalInstance,
  Text,
  useModalContext,
} from '@lobehub/ui';
import { t } from 'i18next';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { densityVars } from '@/styles/densityVars';

interface RenameModalContentProps {
  defaultValue: string;
  description?: string;
  label?: string;
  maxLength?: number;
  onSave: (newTitle: string) => void | Promise<void>;
}

const RenameModalContent = memo<RenameModalContentProps>(
  ({ defaultValue, description, label, maxLength, onSave }) => {
    const { t: tCommon } = useTranslation('common');
    const { close } = useModalContext();
    const [value, setValue] = useState(defaultValue);
    const [loading, setLoading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
      queueMicrotask(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }, []);

    const handleSave = useCallback(async () => {
      if (loading) return;
      const next = value.trim();
      if (!next || next === defaultValue) {
        close();
        return;
      }
      setLoading(true);
      try {
        await onSave(next);
        close();
      } catch {
        // A rejected save keeps the dialog open so the typed title can be
        // retried; `onSave` owns reporting the failure.
      } finally {
        setLoading(false);
      }
    }, [close, defaultValue, loading, onSave, value]);

    return (
      <>
        <Flexbox gap={12} style={{ padding: densityVars.modalPadding }}>
          {description ? <Text type={'secondary'}>{description}</Text> : null}
          <Input
            autoFocus
            aria-label={label ? undefined : tCommon('rename')}
            label={label}
            maxLength={maxLength}
            ref={inputRef}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onPressEnter={handleSave}
          />
        </Flexbox>
        <ModalFooter>
          <Button disabled={loading} onClick={close}>
            {tCommon('cancel')}
          </Button>
          <Button loading={loading} type={'primary'} onClick={handleSave}>
            {tCommon('save')}
          </Button>
        </ModalFooter>
      </>
    );
  },
);

RenameModalContent.displayName = 'RenameModalContent';

export interface OpenRenameModalProps {
  defaultValue: string;
  description?: string;
  label?: string;
  maxLength?: number;
  onSave: (newTitle: string) => void | Promise<void>;
  title?: string;
}

export const openRenameModal = ({
  defaultValue,
  description,
  label,
  maxLength,
  onSave,
  title,
}: OpenRenameModalProps): ModalInstance =>
  createModal({
    content: (
      <RenameModalContent
        defaultValue={defaultValue}
        description={description}
        label={label}
        maxLength={maxLength}
        onSave={onSave}
      />
    ),
    footer: null,
    maskClosable: true,
    styles: {
      content: { padding: 0 },
    },
    title: title ?? t('rename', { ns: 'common' }),
    width: 'min(90vw, 480px)',
  });
