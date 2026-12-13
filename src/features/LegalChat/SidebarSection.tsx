import {
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionRoot,
  accordionStyles,
  AccordionTrigger,
  cx,
} from '@lobehub/ui';
import { type ReactNode, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SectionTitle, useSectionTriggerStyle } from '@/features/NavPanel/components/SectionTitle';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';

export const SidebarSection = ({
  title,
  actions,
  children,
  showActionsWhenOpen = true,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  showActionsWhenOpen?: boolean;
}) => {
  const { t } = useTranslation('topic');
  const [open, setOpen] = useState(true);
  const id = useId();
  const headerStyle = useSectionTriggerStyle();
  const metrics = useNavItemMetrics();
  const inDrawer = !!useCloseMobileNavDrawer();
  const label = t(open ? 'sidebar.collapseSection' : 'sidebar.expandSection', { name: title });
  return (
    <section aria-label={title}>
      <AccordionRoot
        indicatorPlacement="inline"
        value={open ? [id] : []}
        onValueChange={(values) => setOpen(values.includes(id))}
      >
        <AccordionItem value={id}>
          <AccordionHeader
            aria-label={title}
            aria-level={2}
            style={metrics.radius === undefined ? undefined : { borderRadius: metrics.radius }}
          >
            <AccordionTrigger aria-label={label} style={headerStyle}>
              <SectionTitle>{title}</SectionTitle>
            </AccordionTrigger>
            {actions && (!open || showActionsWhenOpen) && (
              <div
                style={{ paddingInlineEnd: metrics.paddingInline }}
                className={cx(
                  accordionStyles.action,
                  accordionStyles.actionBorderless,
                  inDrawer && accordionStyles.actionAlwaysVisible,
                )}
              >
                {actions}
              </div>
            )}
          </AccordionHeader>
          <AccordionPanel keepMounted contentStyle={{ paddingBlockStart: 1, paddingBlockEnd: 0 }}>
            {children}
          </AccordionPanel>
        </AccordionItem>
      </AccordionRoot>
    </section>
  );
};
