import { Button, Flexbox, Input, Select, Tag, Text, toast } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { XIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ModalSection } from '@/components/ModalLayout';
import type {
  PersonalResourceRef,
  PersonalResourceSharing,
  PersonalShareAccess,
} from '@/services/resourcePermission';
import { resourcePermissionActions } from '@/store/resourcePermission';
import { isTrpcErrorCode } from '@/utils/trpcError';

const styles = stylex.create({
  accessField: { flexShrink: 0, width: 112 },
  hiddenLabel: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

const selectClassNames = {
  field: stylex.props(styles.accessField).className,
  label: stylex.props(styles.hiddenLabel).className,
};

export const PersonalViewers = ({
  resource,
  viewers,
  onChange,
}: {
  resource: PersonalResourceRef;
  viewers: PersonalResourceSharing['viewers'];
  onChange: () => Promise<unknown>;
}) => {
  const { t } = useTranslation(['fileShare', 'common']);
  const isPage = resource.kind === 'document';
  const [accessLevel, setAccessLevel] = useState<PersonalShareAccess>('view');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const options = [
    { label: t('viewers.readOnly'), value: 'view' as const },
    { label: t('viewers.editor'), value: 'edit' as const },
  ];
  const write = async (action: () => Promise<void>) => {
    setSaving(true);
    try {
      await action();
      await onChange();
    } catch (error) {
      toast.error(
        t(
          isTrpcErrorCode(error, 'NOT_FOUND')
            ? 'viewers.accountUnavailable'
            : 'popover.updateError',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSection heading={t('viewers.title')}>
      {viewers.map((viewer) => (
        <Flexbox horizontal align={'center'} gap={8} key={viewer.id}>
          <Flexbox flex={1} style={{ minWidth: 0 }}>
            <Text ellipsis title={viewer.email ?? undefined}>
              {viewer.email || viewer.name}
            </Text>
          </Flexbox>
          {isPage ? (
            <Select
              classNames={selectClassNames}
              disabled={saving}
              label={t('viewers.permissionFor', { name: viewer.email || viewer.name })}
              options={options}
              size={'small'}
              value={viewer.accessLevel}
              onChange={(value) =>
                void write(() =>
                  resourcePermissionActions.setPersonalViewerAccess(resource, viewer.id, value),
                )
              }
            />
          ) : (
            <Tag>{t('viewers.readOnly')}</Tag>
          )}
          <Button
            aria-label={t('viewers.revoke', { name: viewer.email || viewer.name })}
            disabled={saving}
            icon={XIcon}
            size={'small'}
            variant={'ghost'}
            onClick={() =>
              void write(() => resourcePermissionActions.revokePersonalViewer(resource, viewer.id))
            }
          />
        </Flexbox>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!email.trim() || saving) return;
          void write(async () => {
            await resourcePermissionActions.grantPersonalViewer(
              resource,
              email,
              isPage ? accessLevel : 'view',
            );
            setEmail('');
          });
        }}
      >
        <Flexbox gap={8}>
          <Input
            required
            aria-label={t('viewers.email')}
            disabled={saving}
            placeholder={t('viewers.email')}
            style={{ flex: 1, minWidth: 0 }}
            type={'email'}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Flexbox horizontal gap={8} justify={'flex-end'}>
            {isPage && (
              <Select
                classNames={selectClassNames}
                disabled={saving}
                label={t('viewers.permission')}
                options={options}
                value={accessLevel}
                onChange={setAccessLevel}
              />
            )}
            <Button disabled={saving || !email.trim()} htmlType={'submit'}>
              {t(isPage ? 'viewers.grantAccess' : 'viewers.grant')}
            </Button>
          </Flexbox>
        </Flexbox>
      </form>
    </ModalSection>
  );
};
