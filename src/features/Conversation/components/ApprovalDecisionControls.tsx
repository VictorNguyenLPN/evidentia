import { registerPendingHotkeyCard } from '@lobechat/shared-tool-ui/pending-hotkeys';
import { Button, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { CornerDownLeft } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useEffect, useId, useRef } from 'react';

import { useDensity } from '@/styles/density';
import { densityTokens } from '@/styles/density.stylex';

import { isSubmitShortcutBlockedByTarget } from './submitShortcutGuard';

interface ApprovalOption<Choice extends string> {
  details?: ReactNode;
  disabled?: boolean;
  id: Choice;
  label: string;
}

interface ApprovalDecisionControlsProps<Choice extends string> {
  actions?: ReactNode;
  choice: Choice;
  choices: readonly ApprovalOption<Choice>[];
  disabled?: boolean;
  label: string;
  onChoiceChange: (choice: Choice) => void;
  onSubmit: () => void | Promise<void>;
  optionListRef?: Ref<HTMLDivElement>;
  submitDisabled?: boolean;
  submitLabel: string;
  submitting?: boolean;
}

const styles = stylex.create({
  container: { width: '100%' },
  footer: {
    alignItems: 'center',
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
    justifyContent: 'flex-end',
    marginBlockStart: '8px',
  },
  footerCompact: { marginBlockStart: '6px' },
  number: {
    color: cssVar.colorTextTertiary,
    flexShrink: 0,
    fontVariantNumeric: 'tabular-nums',
    width: '18px',
  },
  option: {
    alignItems: 'center',
    backgroundColor: { 'default': null, ':hover': cssVar.colorFillTertiary },
    backgroundImage: { 'default': null, ':hover': 'none' },
    borderRadius: `calc(${cssVar.borderRadiusLG} - 2px)`,
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    cursor: 'pointer',
    display: 'flex',
    gap: '8px',
    minHeight: '40px',
    paddingBlock: '7px',
    paddingInline: densityTokens['--lobe-density-card-padding'],
    transition: {
      'default': 'background-color 120ms, color 120ms',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
  },
  optionCompact: { fontSize: '13px', minHeight: '30px', paddingBlock: '5px' },
  optionDisabled: { cursor: 'default' },
  optionContent: { display: 'grid', flex: '1', gap: '3px', lineHeight: 1.4, minWidth: 0 },
  optionList: {
    borderRadius: cssVar.borderRadiusLG,
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    outline: { 'default': null, ':focus-visible': `2px solid ${cssVar.colorPrimary}` },
    outlineOffset: '2px',
  },
  optionSelected: {
    backgroundColor: cssVar.colorFillSecondary,
    backgroundImage: 'none',
    color: cssVar.colorText,
  },
  shortcutHint: {
    alignItems: 'center',
    color: cssVar.colorTextTertiary,
    display: 'inline-flex',
    marginInlineStart: '6px',
  },
  submitButton: {
    borderRadius: `calc(${cssVar.borderRadiusLG} - 2px)`,
    height: '36px',
    minWidth: '88px',
  },
  submitButtonCompact: { height: '28px' },
});

export function ApprovalDecisionControls<Choice extends string>({
  actions,
  choice,
  choices,
  disabled,
  label,
  onChoiceChange,
  onSubmit,
  optionListRef,
  submitDisabled,
  submitLabel,
  submitting,
}: ApprovalDecisionControlsProps<Choice>) {
  const { compact } = useDensity();
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const keyHandler = useRef<(event: KeyboardEvent) => void>(() => {});
  const inactive = disabled || submitting;
  const activeIndex = choices.findIndex(({ id }) => id === choice);
  const commit = () => {
    if (!inactive && !submitDisabled && !choices[activeIndex]?.disabled) void onSubmit();
  };

  useEffect(() => {
    keyHandler.current = (event) => {
      if (
        inactive ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isSubmitShortcutBlockedByTarget(event.target as HTMLElement | null)
      )
        return;

      if (/^[1-9]$/.test(event.key)) {
        const option = choices[Number(event.key) - 1];
        if (option && !option.disabled) {
          event.preventDefault();
          onChoiceChange(option.id);
        }
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        const options = choices.filter((option) => !option.disabled);
        if (options.length === 0) return;
        const direction = event.key === 'ArrowUp' ? -1 : 1;
        const index = options.findIndex(({ id }) => id === choice);
        const nextIndex =
          index === -1 && direction === -1
            ? options.length - 1
            : (index + direction + options.length) % options.length;
        event.preventDefault();
        onChoiceChange(options[nextIndex].id);
      } else if (event.key === 'Enter' && !event.shiftKey && !event.repeat) {
        event.preventDefault();
        if (!submitDisabled && !choices[activeIndex]?.disabled) void onSubmit();
      }
    };
  }, [activeIndex, choice, choices, inactive, onChoiceChange, onSubmit, submitDisabled]);

  useEffect(
    () =>
      registerPendingHotkeyCard({
        contains: (node) => {
          const root = rootRef.current;
          return !!root && (root.closest('[data-pending-hotkey-scope]') ?? root).contains(node);
        },
        onKeyDown: (event) => keyHandler.current(event),
      }),
    [],
  );

  return (
    <Flexbox {...stylex.props(styles.container)} ref={rootRef}>
      <div
        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        aria-label={label}
        {...stylex.props(styles.optionList)}
        ref={optionListRef}
        role="radiogroup"
        tabIndex={0}
      >
        {choices.map((option, index) => {
          const isDisabled = inactive || option.disabled;
          return (
            <div
              aria-checked={choice === option.id}
              aria-disabled={isDisabled || undefined}
              aria-label={option.label}
              id={`${listId}-${index}`}
              key={option.id}
              role="radio"
              {...stylex.props(
                styles.option,
                compact && styles.optionCompact,
                choice === option.id && styles.optionSelected,
                isDisabled && styles.optionDisabled,
              )}
              onClick={() => {
                if (!isDisabled) onChoiceChange(option.id);
              }}
            >
              <span aria-hidden {...stylex.props(styles.number)}>
                {index + 1}.
              </span>
              <span {...stylex.props(styles.optionContent)}>
                <span>{option.label}</span>
                {option.details}
              </span>
            </div>
          );
        })}
      </div>
      <div {...stylex.props(styles.footer, compact && styles.footerCompact)}>
        {actions}
        <Button
          disabled={disabled || submitDisabled || choices[activeIndex]?.disabled}
          loading={submitting}
          size={compact ? 'small' : 'middle'}
          type="primary"
          className={
            stylex.props(styles.submitButton, compact && styles.submitButtonCompact).className
          }
          onClick={commit}
        >
          {submitLabel}
          <span aria-hidden {...stylex.props(styles.shortcutHint)}>
            <CornerDownLeft size={12} />
          </span>
        </Button>
      </div>
    </Flexbox>
  );
}
