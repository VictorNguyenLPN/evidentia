import { ActionIcon, Flexbox, Select } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { Folder, RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useLoadedProjectList, useProjectStore } from '@/store/project';

const noProject = '';
const styles = stylex.create({
  label: {
    clipPath: 'inset(50%)',
    height: 1,
    overflow: 'hidden',
    position: 'absolute',
    whiteSpace: 'nowrap',
    width: 1,
  },
});

export const DraftProjectPicker = ({
  onChange,
  value,
}: {
  onChange: (id: string | null) => void;
  value: string | null;
}) => {
  const { t } = useTranslation(['home', 'chat', 'common']);
  const projects = useLoadedProjectList();
  const { error, isValidating, revalidate } = useProjectStore((s) => s.useFetchProjectList)();
  const unavailable = !!error && !projects;

  return (
    <Flexbox horizontal align="center" gap={4} style={{ minWidth: 0 }}>
      <Select
        showSearch
        classNames={{ label: stylex.props(styles.label).className }}
        disabled={unavailable}
        label={t('chat:taskProject.label')}
        loading={!projects && !unavailable}
        placeholder={t(unavailable ? 'chat:taskProject.loadFailed' : 'legal.mode.chooseProject')}
        popupMatchSelectWidth={220}
        prefix={Folder}
        size="small"
        style={{ maxWidth: 164, minWidth: 0 }}
        value={value}
        variant="borderless"
        options={[
          { label: t('chat:taskProject.none'), value: noProject },
          ...(projects ?? []).map(({ id, name }) => ({ label: name, value: id })),
          ...(projects?.length === 0
            ? [{ disabled: true, label: t('chat:taskProject.empty'), value: '__empty__' }]
            : []),
        ]}
        onChange={(id) => onChange(typeof id === 'string' && id ? id : null)}
      />
      {unavailable && (
        <ActionIcon
          aria-label={t('common:retry')}
          icon={RotateCw}
          loading={isValidating}
          size="small"
          title={t('common:retry')}
          onClick={() => revalidate()}
        />
      )}
    </Flexbox>
  );
};
