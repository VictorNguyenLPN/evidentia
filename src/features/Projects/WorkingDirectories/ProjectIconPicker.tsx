import { ActionIcon, Button, ColorPicker, Flexbox, Icon, primaryColors, Text } from '@lobehub/ui';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ProjectDetail } from '@/store/project';

import { useCanManageProject } from '../useCanManageProject';
import {
  PROJECT_ICONS,
  projectIconAvatar,
  readProjectIconAppearance,
} from './projectIconAppearance';

const DEFAULT_ICON_COLOR = '#3b82f6';
const PROJECT_ICON_COLORS = [
  DEFAULT_ICON_COLOR,
  primaryColors.cyan,
  primaryColors.green,
  primaryColors.gold,
  primaryColors.orange,
  primaryColors.red,
  primaryColors.purple,
  primaryColors.magenta,
];

export const ProjectIconPicker = ({
  project,
  busy,
  onSave,
}: {
  project: ProjectDetail['project'];
  busy: boolean;
  onSave: (avatar: string) => Promise<unknown>;
}) => {
  const { t } = useTranslation(['project', 'common']);
  const saved = readProjectIconAppearance(project.avatar);
  const [iconId, setIconId] = useState(saved?.id ?? PROJECT_ICONS[0].id);
  const [color, setColor] = useState(saved?.color ?? DEFAULT_ICON_COLOR);
  const svgRef = useRef<SVGSVGElement>(null);
  const canManage = useCanManageProject();
  const SelectedIcon = (PROJECT_ICONS.find((item) => item.id === iconId) ?? PROJECT_ICONS[0]).icon;
  const changed = saved?.id !== iconId || saved?.color !== color;

  return (
    <Flexbox gap={12}>
      <Flexbox horizontal align="center" gap={12} wrap="wrap">
        <SelectedIcon color={color} data-project-icon={iconId} ref={svgRef} size={32} />
        <Flexbox horizontal aria-label={t('settings.icon')} gap={4} role="group" wrap="wrap">
          {PROJECT_ICONS.map((option) => (
            <ActionIcon
              active={iconId === option.id}
              aria-label={t(`settings.icons.${option.id}`)}
              aria-pressed={iconId === option.id}
              disabled={busy || !canManage}
              icon={<Icon color={color} icon={option.icon} />}
              key={option.id}
              title={t(`settings.icons.${option.id}`)}
              onClick={() => setIconId(option.id)}
            />
          ))}
        </Flexbox>
      </Flexbox>
      <Flexbox horizontal align="center" gap={12} wrap="wrap">
        <Text>{t('settings.iconColor')}</Text>
        <ColorPicker
          disabled={busy || !canManage}
          presets={PROJECT_ICON_COLORS}
          trigger="field"
          value={color}
          onChange={setColor}
        />
        <Button
          disabled={!changed || busy || !canManage}
          loading={busy}
          type="primary"
          onClick={() => {
            if (svgRef.current) void onSave(projectIconAvatar(svgRef.current));
          }}
        >
          {t('save', { ns: 'common' })}
        </Button>
      </Flexbox>
    </Flexbox>
  );
};
