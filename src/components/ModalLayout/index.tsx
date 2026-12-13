import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { sx } from '@/styles/sx';

const styles = stylex.create({
  body: { display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 },
  heading: { color: cssVar.colorText, fontSize: 14, fontWeight: 600, lineHeight: 1.4, margin: 0 },
  section: { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 },
});

export const ModalBody = ({ children }: { children: ReactNode }) => (
  <div data-modal-body="" {...stylex.props(styles.body)}>
    {children}
  </div>
);

export const ModalSection = ({
  children,
  className,
  heading,
  labelFor,
}: {
  children: ReactNode;
  className?: string;
  heading: ReactNode;
  labelFor?: string;
}) => (
  <section {...sx(styles.section, className)}>
    <h3 {...stylex.props(styles.heading)}>
      {labelFor ? <label htmlFor={labelFor}>{heading}</label> : heading}
    </h3>
    {children}
  </section>
);
