import { Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode } from 'react';

import { useNavItemMetrics } from '../density';

const styles = stylex.create({
  item: {
    marginBlockEnd: 0,
  },
});

const SectionTitle = ({ children }: { children: ReactNode }) => {
  const metrics = useNavItemMetrics();

  return (
    <Text ellipsis color={metrics.sectionLabelColor} fontSize={12} weight={500}>
      {children}
    </Text>
  );
};

export const useSectionTriggerStyle = () => {
  const metrics = useNavItemMetrics();
  return {
    minHeight: metrics.rowHeight,
    boxSizing: 'border-box' as const,
    paddingBlock: metrics.sectionTriggerPaddingBlock,
    paddingInline: metrics.sectionTriggerPaddingInline,
  };
};

/**
 * Class for a sidebar section's `AccordionItem`. Collapsed section headers stack as
 * tightly as nav rows; the parent supplies the same gap in either state.
 */
export const sectionItemClassName = stylex.props(styles.item).className;

export { SectionTitle };
