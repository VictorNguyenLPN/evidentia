import { ActionIcon, Button, ColorPicker, Flexbox, Icon, primaryColors, Text } from '@lobehub/ui';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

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
  avatar,
  busy,
  onDraftChange,
  onSave,
}: {
  avatar?: string | null;
  busy: boolean;
  onDraftChange?: (avatar: string) => void;
  onSave?: (avatar: string) => Promise<unknown>;
}) => {
  const { t } = useTranslation(['project', 'common']);
  const saved = readProjectIconAppearance(avatar);
  const [iconId, setIconId] = useState(saved?.id ?? PROJECT_ICONS[0].id);
  const [color, setColor] = useState(saved?.color ?? DEFAULT_ICON_COLOR);
  const svgRef = useRef<SVGSVGElement>(null);
  const draftChanged = useRef(false);
  const canManage = useCanManageProject();
  const SelectedIcon = (PROJECT_ICONS.find((item) => item.id === iconId) ?? PROJECT_ICONS[0]).icon;
  const changed = saved?.id !== iconId || saved?.color !== color;

  useLayoutEffect(() => {
    if (draftChanged.current && svgRef.current && onDraftChange) {
      draftChanged.current = false;
      onDraftChange(projectIconAvatar(svgRef.current));
    }
  });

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
              onClick={() => {
                draftChanged.current = !!onDraftChange;
                if (option.id === iconId && svgRef.current && onDraftChange) {
                  draftChanged.current = false;
                  onDraftChange(projectIconAvatar(svgRef.current));
                } else {
                  setIconId(option.id);
                }
              }}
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
          onChange={(next) => {
            if (next === color) return;
            draftChanged.current = !!onDraftChange;
            setColor(next);
          }}
        />
        {onSave && (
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
        )}
      </Flexbox>
    </Flexbox>
  );
};
