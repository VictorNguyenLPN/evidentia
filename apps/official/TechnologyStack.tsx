import { Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  Atom,
  Binary,
  Box,
  Boxes,
  Cable,
  Code2,
  Container,
  Database,
  HardDrive,
  Layers,
  Paintbrush,
  Route,
  Table2,
  Terminal,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

const technologyRows = [
  [
    { icon: Atom, name: 'React' },
    { icon: Code2, name: 'TypeScript' },
    { icon: Layers, name: 'Next.js' },
    { icon: Zap, name: 'Vite' },
    { icon: Route, name: 'React Router' },
    { icon: Paintbrush, name: 'StyleX' },
    { icon: Boxes, name: 'Zustand' },
    { icon: Box, name: 'Three.js' },
  ],
  [
    { icon: Terminal, name: 'Bun' },
    { icon: Cable, name: 'tRPC' },
    { icon: Database, name: 'PostgreSQL' },
    { icon: Binary, name: 'pgvector' },
    { icon: Table2, name: 'Drizzle ORM' },
    { icon: Layers, name: 'Redis' },
    { icon: HardDrive, name: 'RustFS' },
    { icon: Container, name: 'Docker' },
  ],
] as const;

const reducedMotion = '@media (prefers-reduced-motion: reduce)';

const slide = stylex.keyframes({
  from: { transform: 'translateX(0)' },
  to: { transform: 'translateX(-50%)' },
});

const styles = stylex.create({
  chip: {
    alignItems: 'center',
    backgroundColor: cssVar.colorBgContainer,
    borderColor: cssVar.colorBorderSecondary,
    borderRadius: 14,
    borderStyle: 'solid',
    borderWidth: 1,
    color: cssVar.colorText,
    display: 'flex',
    fontSize: '0.9375rem',
    fontWeight: 600,
    gap: '0.625rem',
    minWidth: { default: '10rem', [reducedMotion]: 0 },
    paddingBlock: '0.75rem',
    paddingInline: '1rem',
    whiteSpace: 'nowrap',
  },
  duplicate: { display: { default: 'flex', [reducedMotion]: 'none' } },
  group: {
    display: 'flex',
    flexShrink: 0,
    flexWrap: { [reducedMotion]: 'wrap' },
    gap: '0.75rem',
    listStyle: 'none',
    margin: 0,
    paddingBlock: 0,
    paddingInlineEnd: { default: '0.75rem', [reducedMotion]: 0 },
    paddingInlineStart: 0,
    width: { [reducedMotion]: '100%' },
  },
  icon: { color: cssVar.colorTextSecondary, flexShrink: 0 },
  reverse: { animationDirection: 'reverse' },
  rows: { display: 'grid', gap: '0.75rem' },
  track: {
    animationDuration: '40s',
    animationIterationCount: 'infinite',
    animationName: { default: slide, [reducedMotion]: 'none' },
    animationTimingFunction: 'linear',
    display: 'flex',
    width: { default: 'max-content', [reducedMotion]: '100%' },
  },
  viewport: {
    direction: 'ltr',
    maskImage: {
      default: 'linear-gradient(to right, transparent, #000 5%, #000 95%, transparent)',
      [reducedMotion]: 'none',
    },
    minWidth: 0,
    overflow: 'hidden',
  },
});

interface TechnologyStackProps {
  className?: string;
  headingClassName?: string;
}

export const TechnologyStack = ({ className, headingClassName }: TechnologyStackProps) => {
  const { t } = useTranslation('common');

  return (
    <section aria-labelledby="stack-title" className={className} id="stack">
      <h2 className={headingClassName} id="stack-title">
        {t('official.stackTitle')}
      </h2>
      <div {...stylex.props(styles.rows)}>
        {technologyRows.map((row, index) => (
          <div key={row[0].name} {...stylex.props(styles.viewport)}>
            <div {...stylex.props(styles.track, index % 2 === 1 && styles.reverse)}>
              {[false, true].map((duplicate) => (
                <ul
                  aria-hidden={duplicate || undefined}
                  key={duplicate ? 'duplicate' : 'original'}
                  {...stylex.props(styles.group, duplicate && styles.duplicate)}
                >
                  {row.map(({ icon, name }) => (
                    <li key={name} {...stylex.props(styles.chip)}>
                      <Icon
                        aria-hidden
                        className={stylex.props(styles.icon).className}
                        icon={icon}
                        size={19}
                      />
                      {name}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
