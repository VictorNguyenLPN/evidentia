'use client';

import { Center, Flexbox, Icon, Text, Tooltip } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { memo } from 'react';

import { densityTokens } from '@/styles/density.stylex';
import { sx } from '@/styles/sx';

const FOCUS_RING = {
  outlineWidth: { 'default': null, ':focus-visible': '2px' },
  outlineStyle: { 'default': null, ':focus-visible': 'solid' },
  outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
  outlineOffset: { 'default': null, ':focus-visible': '2px' },
} as const;

const styles = stylex.create({
  actionable: {
    cursor: 'pointer',
    padding: 0,
    borderStyle: 'none',
    font: 'inherit',
    color: 'inherit',
    textAlign: 'start',
    touchAction: 'manipulation',
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillQuaternary },
    backgroundImage: { 'default': null, ':hover': 'none' },
    ...FOCUS_RING,
    outlineOffset: { 'default': null, ':focus-visible': '-3px' },
  },
  avatar: {
    flex: 'none',
    alignSelf: 'stretch',
    borderInlineEndWidth: '1px',
    borderInlineEndStyle: 'solid',
    borderInlineEndColor: cssVar.colorBorderSecondary,
    backgroundColor: cssVar.colorFillQuaternary,
    backgroundImage: 'none',
  },
  openLabel: {
    display: 'flex',
    alignItems: 'center',
    height: '28px',
    paddingInline: densityTokens['--lobe-density-content-gap'],
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorBorder,
    borderRadius: '6px',
    fontSize: '13px',
    lineHeight: 1,
    color: cssVar.colorText,
    whiteSpace: 'nowrap',
    backgroundColor: cssVar.colorBgContainer,
    backgroundImage: 'none',
  },
  actionButton: {
    cursor: 'pointer',
    height: '28px',
    paddingInline: densityTokens['--lobe-density-content-gap'],
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorBorder,
    borderRadius: '6px',
    fontSize: '13px',
    lineHeight: 1,
    color: cssVar.colorText,
    whiteSpace: 'nowrap',
    backgroundColor: { 'default': cssVar.colorBgContainer, ':hover': cssVar.colorFillQuaternary },
    backgroundImage: { 'default': 'none', ':hover': 'none' },
    ...FOCUS_RING,
  },
  container: {
    overflow: 'hidden',
    width: '100%',
    height: '64px',
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: '12px',
    color: cssVar.colorText,
    backgroundColor: cssVar.colorBgContainer,
    backgroundImage: 'none',
  },
  content: { overflow: 'hidden', minWidth: 0 },
  desc: { fontSize: '12px', lineHeight: 1.3, color: cssVar.colorTextTertiary },
  title: { fontWeight: 500, lineHeight: 1.35 },
  trigger: { display: 'flex', alignItems: 'center', flex: '1', minWidth: 0, height: '100%' },
});

export interface PortalResourceCardProps {
  className?: string;
  description?: ReactNode;
  expanded?: boolean;
  icon?: ReactNode;
  onOpen?: () => void;
  onSecondaryAction?: () => void;
  openLabel?: ReactNode;
  secondaryAction?: ReactNode;
  secondaryActionLabel?: ReactNode;
  title: ReactNode;
  tooltip?: ReactNode;
  triggerId?: string;
}

const PortalResourceCard = memo<PortalResourceCardProps>(
  ({
    className,
    description,
    expanded,
    icon,
    openLabel,
    secondaryAction,
    secondaryActionLabel,
    title,
    tooltip,
    triggerId,
    onOpen,
    onSecondaryAction,
  }) => {
    const content = (
      <>
        <Center aria-hidden horizontal as="span" {...stylex.props(styles.avatar)} width={64}>
          {icon ?? <Icon icon={FileText} size={28} />}
        </Center>
        <Flexbox as="span" {...stylex.props(styles.content)} flex={1} gap={4} paddingInline={12}>
          <Text ellipsis as="span" {...stylex.props(styles.title)}>
            {title}
          </Text>
          {description && (
            <Text ellipsis as="span" {...stylex.props(styles.desc)}>
              {description}
            </Text>
          )}
        </Flexbox>
        {onOpen && openLabel && (
          <Flexbox aria-hidden as="span" flex={'none'} style={{ paddingInlineEnd: 10 }}>
            <span {...stylex.props(styles.openLabel)}>{openLabel}</span>
          </Flexbox>
        )}
      </>
    );
    const card = (
      <Flexbox horizontal align={'center'} {...sx(styles.container, className)}>
        {onOpen ? (
          <button
            aria-expanded={expanded}
            {...stylex.props(styles.trigger, styles.actionable)}
            id={triggerId}
            type="button"
            onClick={onOpen}
          >
            {content}
          </button>
        ) : (
          <div {...stylex.props(styles.trigger)}>{content}</div>
        )}
        {(secondaryAction || secondaryActionLabel) && (
          <Flexbox flex={'none'} style={{ paddingInlineEnd: 10 }}>
            {secondaryAction ?? (
              <>
                {onSecondaryAction ? (
                  <button
                    {...stylex.props(styles.actionButton)}
                    type={'button'}
                    onClick={onSecondaryAction}
                  >
                    {secondaryActionLabel}
                  </button>
                ) : (
                  <div aria-hidden {...stylex.props(styles.openLabel)}>
                    {secondaryActionLabel}
                  </div>
                )}
              </>
            )}
          </Flexbox>
        )}
      </Flexbox>
    );

    return tooltip ? (
      <Tooltip placement={'topLeft'} title={tooltip}>
        {card}
      </Tooltip>
    ) : (
      card
    );
  },
);

PortalResourceCard.displayName = 'PortalResourceCard';

export { PortalResourceCard };
