'use client';

import {
  Button,
  createModal,
  Input,
  ModalFooter,
  type ModalInstance,
  Text,
  useModalContext,
} from '@lobehub/ui';
import { t } from 'i18next';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { InlineErrorText } from '@/components/InlineErrorText';
import type { InlineErrorState } from '@/components/InlineErrorText/errorDetail';
import { ModalBody, ModalSection } from '@/components/ModalLayout';

type RenameFeedback = string | InlineErrorState | void;

export interface OpenRenameModalProps {
  allowEmpty?: boolean;
  defaultValue: string;
  description?: string;
  label?: string;
  maxLength?: number;
  onSave: (newTitle: string) => RenameFeedback | Promise<RenameFeedback>;
  placeholder?: string;
  submitLabel?: string;
  title?: string;
  validate?: (newTitle: string) => string | undefined;
}

const RenameModalContent = ({
  allowEmpty,
  defaultValue,
  description,
  label,
  maxLength,
  onSave,
  placeholder,
  submitLabel,
  validate,
}: OpenRenameModalProps) => {
  const { t } = useTranslation('common');
  const { close } = useModalContext();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(defaultValue);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<InlineErrorState>();
  const next = value.trim();
  const canSave = (allowEmpty || !!next) && next !== defaultValue.trim();

  useEffect(() => {
    queueMicrotask(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  }, []);

  const handleSave = async () => {
    if (loading || !canSave) return;
    const validationError = validate?.(next);
    if (validationError) {
      setError({ summary: validationError });
      return;
    }

    setError(undefined);
    setLoading(true);
    try {
      const feedback = await onSave(next);
      if (feedback) {
        setError(typeof feedback === 'string' ? { summary: feedback } : feedback);
        return;
      }
      close();
    } catch {
      // Callers that reject report the failure themselves. Keep the typed name available to retry.
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <ModalBody>
        <ModalSection heading={label ?? t('renameName')} labelFor={id}>
          {description && <Text type="secondary">{description}</Text>}
          <Input
            autoFocus
            id={id}
            maxLength={maxLength}
            placeholder={placeholder}
            readOnly={loading}
            ref={inputRef}
            value={value}
            onPressEnter={handleSave}
            onChange={(event) => {
              setValue(event.target.value);
              setError(undefined);
            }}
          />
          {error && <InlineErrorText detail={error.detail}>{error.summary}</InlineErrorText>}
        </ModalSection>
      </ModalBody>
      <ModalFooter>
        <Button disabled={loading} onClick={close}>
          {t('cancel')}
        </Button>
        <Button disabled={!canSave} loading={loading} type="primary" onClick={handleSave}>
          {submitLabel ?? t('save')}
        </Button>
      </ModalFooter>
    </>
  );
};

export const openRenameModal = (props: OpenRenameModalProps): ModalInstance =>
  createModal({
    content: <RenameModalContent {...props} />,
    footer: null,
    maskClosable: true,
    title: props.title ?? t('rename', { ns: 'common' }),
    width: 'min(90vw, 480px)',
  });
