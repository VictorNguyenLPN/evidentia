import {
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  accordionStyles,
  AccordionTrigger,
  ContextMenuTrigger,
  cx,
  type DropdownItem,
  Flexbox,
} from '@lobehub/ui';
import type { ReactNode } from 'react';

import { SectionTitle, useSectionTriggerStyle } from '@/features/NavPanel/components/SectionTitle';

interface ProviderSectionProps {
  action?: ReactNode;
  children: ReactNode;
  contextMenuItems: DropdownItem[];
  title: string;
  value: string;
}

export const ProviderSection = ({
  action,
  children,
  contextMenuItems,
  title,
  value,
}: ProviderSectionProps) => {
  const sectionTriggerStyle = useSectionTriggerStyle();

  return (
    <AccordionItem value={value}>
      <ContextMenuTrigger items={contextMenuItems}>
        <AccordionHeader>
          <AccordionTrigger style={sectionTriggerStyle}>
            <SectionTitle>{title}</SectionTitle>
          </AccordionTrigger>
          {action && (
            <div
              className={cx(
                'accordion-action',
                accordionStyles.action,
                accordionStyles.actionBorderless,
              )}
            >
              {action}
            </div>
          )}
        </AccordionHeader>
      </ContextMenuTrigger>
      <AccordionPanel>
        <Flexbox gap={4} paddingBlock={1}>
          {children}
        </Flexbox>
      </AccordionPanel>
    </AccordionItem>
  );
};
