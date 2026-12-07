'use client';

import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { WorkspaceLink } from '@/features/Workspace/WorkspaceLink';

import { useNavItemMetrics } from '../density';
import { NavItem } from './NavItem';

const styles = stylex.create({
  label: {
    color: {
      default: 'inherit',
      [stylex.when.ancestor(':hover')]: cssVar.colorText,
    },
  },
});

const BackToHomeNavItem = ({
  hoverTextOnly,
  paddingInline,
}: {
  hoverTextOnly?: boolean;
  paddingInline?: number;
}) => {
  const { t } = useTranslation('common');
  const { panelPaddingInline } = useNavItemMetrics();
  const label = t('navigation.backToHome');

  return (
    <Flexbox paddingInline={paddingInline ?? panelPaddingInline} width="100%">
      <WorkspaceLink to="/" {...stylex.props(hoverTextOnly && stylex.defaultMarker())}>
        <NavItem
          clickable={!hoverTextOnly}
          icon={ChevronLeftIcon}
          title={hoverTextOnly ? <span {...stylex.props(styles.label)}>{label}</span> : label}
        />
      </WorkspaceLink>
    </Flexbox>
  );
};

export { BackToHomeNavItem };
