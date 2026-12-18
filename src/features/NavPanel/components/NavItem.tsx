'use client';

import { type BlockProps, type DropdownItem, type IconProps } from '@lobehub/ui';
import {
  Block,
  Center,
  ContextMenuTrigger,
  createStaticStyles,
  cssVar,
  cx,
  Flexbox,
  Icon,
  Spin,
  Text,
} from '@lobehub/ui';
import { type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { memo } from 'react';

import { WorkspaceLink, type WorkspaceLinkProps } from '@/features/Workspace/WorkspaceLink';
import { isModifierClick } from '@/utils/navigation';

import { useNavItemMetrics } from '../density';
import { useCloseMobileNavDrawer } from '../MobileDrawerContext';
import { type LazyActions, useLazyActions } from './useLazyActions';
import {
  NAV_ITEM_ACTIONS_INSET_VAR,
  NAV_ITEM_CONTENT_FADE,
  TITLE_MARQUEE_FADE,
  TITLE_MARQUEE_FADE_END_VAR,
  TITLE_MARQUEE_FADE_START_VAR,
  useTitleMarquee,
  useTitleMarqueeAvailable,
} from './useTitleMarquee';

const ACTION_CLASS_NAME = 'nav-item-actions';
const CONTENT_CLASS_NAME = 'nav-item-content';

const styles = createStaticStyles(({ css, cssVar }) => ({
  container: css`
    user-select: none;
    overflow: hidden;
    min-width: 32px;

    &:has(> .${ACTION_CLASS_NAME}) {
      ${NAV_ITEM_ACTIONS_INSET_VAR}: 28px;

      /* Ignore focus guards and the menu's aria-owns portal marker. */
      &:has(
        .${ACTION_CLASS_NAME} > :nth-child(2 of :not([data-base-ui-focus-guard], [aria-owns]))
      ) {
        ${NAV_ITEM_ACTIONS_INSET_VAR}: 54px;
      }

      &:hover > [data-clickable][data-variant='borderless'] {
        background-color: ${cssVar.colorFillTertiary};
      }

      &:hover > [data-clickable][data-variant='filled'] {
        background-color: ${cssVar.colorFillSecondary};
      }

      &:hover,
      &:focus-visible,
      &:has(:focus-visible),
      &:has([data-popup-open]) {
        .${ACTION_CLASS_NAME} {
          pointer-events: auto;
          opacity: 1;
        }

        /* Fade the covered text itself instead of painting a row-colored plate over it,
           so the overlay matches any row background (hover / active / none). */
        .${CONTENT_CLASS_NAME} {
          mask-image: linear-gradient(
            var(--nav-item-fade-direction, to right),
            black calc(100% - var(${NAV_ITEM_ACTIONS_INSET_VAR}) - ${NAV_ITEM_CONTENT_FADE}px),
            transparent calc(100% - var(${NAV_ITEM_ACTIONS_INSET_VAR}))
          );
        }
      }
    }

    &:dir(rtl) {
      --nav-item-fade-direction: to left;
    }

    /* Overlay instead of in-flow so revealing the actions never re-truncates the title. */
    .${ACTION_CLASS_NAME} {
      pointer-events: none;

      position: absolute;
      inset-block: 0;
      inset-inline-end: 0;

      padding-inline-end: 6px;

      opacity: 0;
    }
  `,
  marqueeText: css`
    display: block;
    width: max-content;
  `,
  /* Clipped titles fade out at the right edge instead of ending in an ellipsis,
     which spends ~3ch of row width on punctuation. The box is as wide as the
     row, so a title that fits never reaches the fade. While hovered, the
     marquee animates both edge widths (see useTitleMarquee). */
  marqueeViewport: css`
    ${TITLE_MARQUEE_FADE_END_VAR}: ${TITLE_MARQUEE_FADE}px;

    overflow: hidden;
    display: block;
    white-space: nowrap;

    mask-image: linear-gradient(
      to right,
      transparent,
      black var(${TITLE_MARQUEE_FADE_START_VAR}, 0px),
      black calc(100% - var(${TITLE_MARQUEE_FADE_END_VAR})),
      transparent
    );
  `,
}));

export interface NavItemSlots {
  /** Stacked under the leading icon, e.g. a short status label on a two-line row. */
  iconBelow?: ReactNode;
  iconPostfix?: ReactNode;
  titlePrefix?: ReactNode;
  /** Passive status after the title. Clicking it still selects the row. */
  titleSuffix?: ReactNode;
}

export interface NavItemProps extends Omit<BlockProps, 'children' | 'title'> {
  /**
   * Pass a thunk to defer mounting until the row is first pointed at or focused.
   * Actions are invisible until `:hover` anyway, and an overlay-bearing action (a
   * dropdown, a popover) costs a dozen fibers per row — enough to matter in a
   * list. Focus counts as well as the pointer: a keyboard user tabs to the row
   * and must still find the actions in the tab order. Once mounted it stays
   * mounted, so an open popup survives the pointer leaving the row.
   */
  actions?: LazyActions;
  active?: boolean;
  contextMenuItems?: DropdownItem[] | (() => DropdownItem[]);
  /**
   * Optional second line rendered under the title (e.g. a topic's project
   * directory). When set, the row grows to fit both lines; when omitted the
   * layout is byte-identical to a single-line row.
   */
  description?: ReactNode;
  disabled?: boolean;
  /** Trailing content that handles its own clicks. Use `slots.titleSuffix` for passive status. */
  extra?: ReactNode;
  /**
   * Optional href for cmd+click to open in new tab
   */
  href?: string;
  icon?: IconProps['icon'];
  iconColor?: string;
  iconSize?: number;
  loading?: boolean;
  slots?: NavItemSlots;
  title: ReactNode;
  /**
   * Override the title text color. Defaults to colorText when active and
   * colorTextSecondary otherwise. Pass cssVar.colorText to keep a row's title
   * fully emphasized regardless of active state (e.g. topic titles).
   */
  titleColor?: string;
  /**
   * Reveal an overflowing title by sliding it to its tail while the row is
   * hovered. Use for rows whose titles are
   * long free text (topic titles); at rest a clipped title fades out at its
   * right edge instead of ending in an ellipsis. Under reduced motion or an
   * RTL locale the row keeps the ellipsis, since the slide and the
   * edge fades assume left-to-right text.
   */
  titleMarquee?: boolean;
  /** Workspace-aware destination for a row that can also have independent action buttons. */
  workspaceLink?: Pick<WorkspaceLinkProps, 'reloadDocument' | 'to'>;
}

const NavItem = memo<NavItemProps>(
  ({
    className,
    actions,
    contextMenuItems,
    active,
    href,
    icon,
    iconColor: iconColorProp,
    iconSize: iconSizeProp,
    title,
    titleColor,
    titleMarquee,
    description,
    onClick,
    disabled,
    loading,
    extra,
    slots,
    style,
    onFocus,
    onPointerEnter,
    onPointerLeave,
    workspaceLink,
    ...rest
  }) => {
    const metrics = useNavItemMetrics();
    const inDrawer = !!useCloseMobileNavDrawer();
    const iconSize = iconSizeProp ?? metrics.iconSize;
    const { mount: mountLazyActions, node: renderedActions } = useLazyActions(actions, inDrawer);
    const marqueeAvailable = useTitleMarqueeAvailable();
    const marquee = !!titleMarquee && typeof title === 'string' && marqueeAvailable && !inDrawer;
    const {
      start: startTitleMarquee,
      stop: stopTitleMarquee,
      textRef: titleTextRef,
      viewportRef: titleViewportRef,
    } = useTitleMarquee(marquee, typeof title === 'string' ? title : undefined);

    const handlePointerEnter = (e: PointerEvent<HTMLDivElement>) => {
      mountLazyActions();
      if (e.pointerType !== 'touch') startTitleMarquee();
      onPointerEnter?.(e);
    };

    const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
      stopTitleMarquee();
      onPointerLeave?.(e);
    };

    // Focus, not just the pointer: a keyboard user reaches the row by tabbing,
    // which never fires `pointerenter`. Without this the actions would be absent
    // from the tab order entirely rather than merely invisible.
    const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
      mountLazyActions();
      onFocus?.(e);
    };

    const iconColor = iconColorProp ?? (active ? cssVar.colorText : cssVar.colorTextDescription);
    const textColor = titleColor ?? (active ? cssVar.colorText : cssVar.colorTextSecondary);
    const variant = active ? 'filled' : 'borderless';

    const { titlePrefix, titleSuffix, iconBelow, iconPostfix } = slots || {};
    const linkProps = workspaceLink
      ? { as: WorkspaceLink, ...workspaceLink }
      : href
        ? { as: 'a' as const, href }
        : {};
    const splitActions = !!actions && (!!workspaceLink || !!href || rest.role === 'button');

    const mergedStyle =
      href || workspaceLink || disabled || style || metrics.radius !== undefined
        ? {
            ...(metrics.radius === undefined ? undefined : { borderRadius: metrics.radius }),
            ...(href || workspaceLink ? { color: 'inherit', textDecoration: 'none' } : undefined),
            // `disabled` only blocks the click by itself — dim the row so the
            // blocked state is visible instead of a silently dead button.
            ...(disabled ? { cursor: 'not-allowed', opacity: 0.5 } : undefined),
            ...style,
          }
        : undefined;

    // A description stacks the title in a column, where `flex: 1` would grow it vertically.
    const titleStyle = description ? undefined : { flex: 1 };
    const titleNode = marquee ? (
      <Text color={textColor} fontSize={metrics.fontSize} style={{ ...titleStyle, minWidth: 0 }}>
        <span className={styles.marqueeViewport} ref={titleViewportRef}>
          <span className={styles.marqueeText} ref={titleTextRef}>
            {title}
          </span>
        </span>
      </Text>
    ) : (
      <Text
        ellipsis
        color={textColor}
        fontSize={metrics.fontSize}
        style={titleStyle}
        title={titleMarquee && !inDrawer && typeof title === 'string' ? title : undefined}
      >
        {title}
      </Text>
    );

    const iconNode = icon && (
      <Center
        flex={'none'}
        // With a description the row is two lines tall; align the leading icon
        // to the title's first line (match its line-height) instead of letting
        // it center across both lines, which drops it into the gap.
        height={description ? metrics.lineHeight : metrics.iconBox}
        style={description ? { alignSelf: 'flex-start' } : undefined}
        width={metrics.iconBox}
      >
        {loading ? (
          <Spin size={iconSize} variant="network" />
        ) : (
          <Icon color={iconColor} icon={icon} size={iconSize} />
        )}
      </Center>
    );

    const actionNode = actions && (
      <Flexbox
        horizontal
        align={'center'}
        className={inDrawer ? undefined : ACTION_CLASS_NAME}
        data-nav-item-actions=""
        flex={inDrawer ? 'none' : undefined}
        gap={2}
        justify={'flex-end'}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        {renderedActions}
      </Flexbox>
    );

    const row = (
      <Block
        horizontal
        align={'center'}
        allowShrink={splitActions}
        aria-disabled={disabled || undefined}
        className={cx(!splitActions && styles.container, className)}
        clickable={!disabled}
        data-nav-item={splitActions ? undefined : ''}
        flex={splitActions ? 1 : undefined}
        gap={metrics.gap}
        height={description ? undefined : metrics.rowHeight}
        paddingBlock={description ? metrics.twoLinePaddingBlock : undefined}
        paddingInline={metrics.paddingInline}
        style={mergedStyle}
        variant={variant}
        onClick={(e) => {
          // Always prevent default <a> navigation for normal clicks to avoid full page reload.
          // This must run before any early return to ensure SPA navigation is never bypassed.
          if (disabled || (href && !isModifierClick(e))) {
            e.preventDefault();
          }
          if (disabled) return;
          onClick?.(e);
        }}
        {...linkProps}
        {...rest}
        onFocus={splitActions ? undefined : handleFocus}
        onPointerEnter={splitActions ? undefined : handlePointerEnter}
        onPointerLeave={splitActions ? undefined : handlePointerLeave}
      >
        {iconNode && iconBelow ? (
          <Flexbox
            align={'center'}
            flex={'none'}
            gap={2}
            style={description ? { alignSelf: 'flex-start' } : undefined}
            // Keep the icon column width so the title does not shift; a wider
            // label overflows evenly into the gaps around it.
            width={metrics.iconBox}
          >
            {iconNode}
            {iconBelow}
          </Flexbox>
        ) : (
          iconNode
        )}

        {iconPostfix}
        <Flexbox
          horizontal
          align={'center'}
          className={CONTENT_CLASS_NAME}
          data-nav-item-content=""
          flex={1}
          gap={8}
          style={{ overflow: 'hidden' }}
        >
          {titlePrefix}
          {description ? (
            <Flexbox flex={1} gap={metrics.twoLineGap} style={{ overflow: 'hidden' }}>
              {titleNode}
              {description}
            </Flexbox>
          ) : (
            titleNode
          )}
          {titleSuffix}
          {extra && (
            <Flexbox
              horizontal
              align={'center'}
              gap={2}
              justify={'flex-end'}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              {extra}
            </Flexbox>
          )}
        </Flexbox>
        {!splitActions && actionNode}
      </Block>
    );
    // Keep action buttons outside the link or expandable button in the accessibility tree.
    const content = splitActions ? (
      <Flexbox
        horizontal
        align={'center'}
        className={styles.container}
        data-nav-item=""
        style={{
          paddingInlineEnd: inDrawer ? metrics.paddingInline : undefined,
          position: 'relative',
        }}
        onFocus={handleFocus}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      >
        {row}
        {actionNode}
      </Flexbox>
    ) : (
      row
    );
    if (!contextMenuItems) return content;
    return <ContextMenuTrigger items={contextMenuItems}>{content}</ContextMenuTrigger>;
  },
);

NavItem.displayName = 'NavItem';

export { NavItem };
