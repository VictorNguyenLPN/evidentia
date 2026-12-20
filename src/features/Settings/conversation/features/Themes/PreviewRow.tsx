import { Flexbox } from '@lobehub/ui';
import { Form } from '@lobehub/ui/form';
import * as stylex from '@stylexjs/stylex';
import { type PropsWithChildren, type ReactNode } from 'react';

const styles = stylex.create({
  control: {
    marginInlineStart: 'auto',
    maxWidth: '100%',
    minWidth: 0,
  },
  preview: { minWidth: 0, overflowX: 'auto', width: '100%' },
  wideControl: { width: 'clamp(128px, 50%, 240px)' },
});

interface PreviewRowProps {
  control: ReactNode;
  title: ReactNode;
  wideControl?: boolean;
}

export const PreviewRow = ({
  children,
  control,
  title,
  wideControl,
}: PropsWithChildren<PreviewRowProps>) => (
  <Flexbox gap={12} width="100%">
    <Flexbox horizontal align="center" gap={8} justify="space-between" wrap="wrap">
      <Form.Title title={title} />
      <div {...stylex.props(styles.control, wideControl && styles.wideControl)}>{control}</div>
    </Flexbox>
    <div {...stylex.props(styles.preview)}>{children}</div>
  </Flexbox>
);
