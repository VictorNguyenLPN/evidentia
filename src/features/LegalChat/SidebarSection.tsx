import { ActionIcon, Flexbox } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SectionTitle, useSectionTriggerStyle } from '@/features/NavPanel/components/SectionTitle';

const styles = stylex.create({
  heading: { margin: 0, fontSize: 'inherit', lineHeight: 1, flex: '1' },
});

export const SidebarSection = ({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) => {
  const { t } = useTranslation('topic');
  const [open, setOpen] = useState(true);
  const id = useId();
  const headerStyle = useSectionTriggerStyle();
  const label = t(open ? 'sidebar.collapseSection' : 'sidebar.expandSection', { name: title });
  return (
    <section aria-label={title}>
      <Flexbox horizontal align="center" gap={4} style={headerStyle}>
        <ActionIcon
          aria-controls={id}
          aria-expanded={open}
          aria-label={label}
          icon={open ? ChevronDown : ChevronRight}
          size="small"
          title={label}
          onClick={() => setOpen(!open)}
        />
        <h2 className={stylex.props(styles.heading).className}>
          <SectionTitle>{title}</SectionTitle>
        </h2>
        {actions}
      </Flexbox>
      <div hidden={!open} id={id}>
        {children}
      </div>
    </section>
  );
};
