import { Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { ChevronRight, CircleAlert, type LucideIcon } from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { useDensity } from '@/styles/density';

const styles = stylex.create({
  row: {
    alignItems: 'center',
    color: cssVar.colorTextSecondary,
    display: 'flex',
    fontSize: 14,
    gap: 8,
    minHeight: 30,
    overflowWrap: 'anywhere',
    width: 'fit-content',
  },
  summary: {
    color: { 'default': cssVar.colorTextSecondary, ':hover': cssVar.colorText },
    cursor: 'pointer',
    display: { 'default': 'flex', '::-webkit-details-marker': 'none' },
    listStyle: 'none',
  },
  compactSummary: { fontSize: 12 },
  chevron: {
    flexShrink: 0,
    transform: 'none',
    transition: `transform 150ms ${cssVar.motionEaseOut}`,
  },
  chevronOpen: { transform: 'rotate(90deg)' },
  panel: {
    backgroundColor: cssVar.colorFillQuaternary,
    borderColor: cssVar.colorBorder,
    borderStyle: 'solid',
    borderWidth: 1,
    borderRadius: cssVar.borderRadiusLG,
    color: cssVar.colorTextSecondary,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginBlockStart: '4px',
    marginBlockEnd: '8px',
    minWidth: 0,
    overflowWrap: 'anywhere',
    paddingBlock: '10px',
    paddingInline: '12px',
  },
  rowText: { minWidth: 0, overflowWrap: 'anywhere' },
  failed: { color: cssVar.colorError },
});

export const ActivityPanel = ({ children }: { children: ReactNode }) => (
  <div {...stylex.props(styles.panel)}>{children}</div>
);

export const ActivityStep = ({
  children,
  detail,
  failed,
  icon,
  label,
  query,
}: {
  children?: ReactNode;
  detail: string;
  failed?: boolean;
  icon: LucideIcon;
  label: string;
  query?: string;
}) => {
  const { compact } = useDensity();
  const [open, setOpen] = useState(false);
  const heading = (
    <>
      <Icon icon={icon} size={15} style={{ flexShrink: 0 }} />
      <span {...stylex.props(styles.rowText)}>
        <span>{label}</span>
        {query && (
          <>
            {' '}
            · <span>{query}</span>
          </>
        )}{' '}
        · <span {...stylex.props(failed && styles.failed)}>{detail}</span>
      </span>
      {failed && <Icon color={cssVar.colorError} icon={CircleAlert} size={14} />}
    </>
  );
  if (!children)
    return <div {...stylex.props(styles.row, compact && styles.compactSummary)}>{heading}</div>;
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary {...stylex.props(styles.row, compact && styles.compactSummary, styles.summary)}>
        {heading}
        <Icon
          className={stylex.props(styles.chevron, open && styles.chevronOpen).className}
          icon={ChevronRight}
          size={14}
        />
      </summary>
      <ActivityPanel>{children}</ActivityPanel>
    </details>
  );
};
