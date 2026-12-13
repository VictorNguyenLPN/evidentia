import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { isTitleSubmitKey } from '@/features/PageEditor/usePageTitleInteractions';
import { densityTokens } from '@/styles/density.stylex';

const styles = stylex.create({
  label: {
    alignContent: 'center',
    borderRadius: cssVar.borderRadiusSM,
    borderWidth: 0,
    boxSizing: 'border-box',
    color: cssVar.colorText,
    display: 'block',
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: 500,
    lineHeight: 'inherit',
    maxWidth: '100%',
    minHeight: densityTokens['--lobe-density-icon-box'],
    minWidth: 0,
    outlineColor: { 'default': null, ':focus-visible': cssVar.colorPrimary },
    outlineOffset: { 'default': null, ':focus-visible': -2 },
    outlineStyle: { 'default': null, ':focus-visible': 'solid' },
    outlineWidth: { 'default': null, ':focus-visible': 2 },
    paddingBlock: 0,
    paddingInline:
      'calc((var(--lobe-density-icon-box) - var(--lobe-density-header-small-icon-size)) / 2)',
    textAlign: 'start',
  },
  labelText: {
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  button: { cursor: 'pointer' },
  input: {
    backgroundColor: cssVar.colorBgContainer,
    boxShadow: `inset 0 0 0 1px ${cssVar.colorBorder}`,
    width: 240,
  },
});

export const SpacesPageTitle = ({
  onRename,
  title,
}: {
  onRename?: (title: string) => void;
  title: string;
}) => {
  const { t } = useTranslation('common');
  const [draft, setDraft] = useState<string | null>(null);
  const editing = !!onRename && draft !== null;
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      buttonRef.current?.focus();
    }
  }, [editing]);

  const commit = (value: string) => {
    setDraft(null);
    const next = value.trim();
    if (next && next !== title) onRename?.(next);
  };

  if (editing)
    return (
      <input
        {...stylex.props(styles.label, styles.input)}
        aria-label={t('rename')}
        ref={inputRef}
        value={draft}
        onBlur={(event) => commit(event.currentTarget.value)}
        onChange={(event) => setDraft(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            restoreFocus.current = true;
            setDraft(null);
          } else if (isTitleSubmitKey(event)) {
            event.preventDefault();
            restoreFocus.current = true;
            commit(event.currentTarget.value);
          }
        }}
      />
    );

  return onRename ? (
    <button
      {...stylex.props(styles.label, styles.labelText, styles.button)}
      ref={buttonRef}
      title={title}
      type="button"
      onClick={() => setDraft(title)}
    >
      {title}
    </button>
  ) : (
    <span {...stylex.props(styles.label, styles.labelText)} title={title}>
      {title}
    </span>
  );
};
