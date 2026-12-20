import { Icon } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  Atom,
  Binary,
  Box,
  Boxes,
  Cable,
  Cloud,
  Code2,
  Container,
  Database,
  Globe,
  HardDrive,
  Languages,
  Layers,
  ListFilter,
  Move,
  Paintbrush,
  PanelsTopLeft,
  Route,
  Search,
  ShieldCheck,
  Table2,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';
import type { PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

const technologyRows = [
  [
    { icon: Atom, name: 'React' },
    { icon: Code2, name: 'TypeScript' },
    { icon: Layers, name: 'Next.js' },
    { icon: Zap, name: 'Vite' },
    { icon: Route, name: 'React Router' },
    { icon: PanelsTopLeft, name: 'Lobe UI' },
    { icon: Paintbrush, name: 'StyleX' },
    { icon: Boxes, name: 'Zustand' },
    { icon: Languages, name: 'i18next' },
    { icon: Move, name: 'Motion' },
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
    { icon: Code2, name: 'Python' },
    { icon: ListFilter, name: 'BM25S' },
    { icon: Search, name: 'Elasticsearch' },
    { icon: Globe, name: 'SearXNG' },
    { icon: Container, name: 'Docker' },
    { icon: Boxes, name: 'Docker Compose' },
    { icon: ShieldCheck, name: 'Caddy' },
    { icon: Workflow, name: 'GitHub Actions' },
    { icon: Cloud, name: 'AWS' },
  ],
] as const;

const reducedMotion = '@media (prefers-reduced-motion: reduce)';
const secondsPerChip = 5;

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
  track: (duration: string) => ({
    animationDuration: duration,
    animationIterationCount: 'infinite',
    animationName: { default: slide, [reducedMotion]: 'none' },
    animationTimingFunction: 'linear',
    display: 'flex',
    width: { default: 'max-content', [reducedMotion]: '100%' },
  }),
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

const updateRowPlayback = (event: PointerEvent<HTMLDivElement>) => {
  if (event.pointerType === 'touch') return;

  event.currentTarget.firstElementChild?.getAnimations().forEach((animation) => {
    if (event.type === 'pointerenter') animation.pause();
    else animation.play();
  });
};

export const TechnologyStack = ({ className, headingClassName }: TechnologyStackProps) => {
  const { t } = useTranslation('common');

  return (
    <section aria-labelledby="stack-title" className={className} id="stack">
      <h2 className={headingClassName} id="stack-title">
        {t('official.stackTitle')}
      </h2>
      <div {...stylex.props(styles.rows)}>
        {technologyRows.map((row, index) => (
          <div
            key={row[0].name}
            onPointerEnter={updateRowPlayback}
            onPointerLeave={updateRowPlayback}
            {...stylex.props(styles.viewport)}
          >
            <div
              {...stylex.props(
                styles.track(`${row.length * secondsPerChip}s`),
                index % 2 === 1 && styles.reverse,
              )}
            >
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
