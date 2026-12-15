import {
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionRoot,
  accordionStyles,
  AccordionTrigger,
  ContextMenuTrigger,
  cx,
  type DropdownItem,
  Flexbox,
} from '@lobehub/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { SectionTitle, useSectionTriggerStyle } from '@/features/NavPanel/components/SectionTitle';

interface ProviderSectionProps {
  action?: ReactNode;
  children: ReactNode;
  contextMenuItems?: DropdownItem[];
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
  const header = (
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
  );

  return (
    <AccordionItem value={value}>
      {contextMenuItems?.length ? (
        <ContextMenuTrigger items={contextMenuItems}>{header}</ContextMenuTrigger>
      ) : (
        header
      )}
      <AccordionPanel>
        <Flexbox gap={4} paddingBlock={1}>
          {children}
        </Flexbox>
      </AccordionPanel>
    </AccordionItem>
  );
};

export const ProviderSearchResults = ({ children }: { children: ReactNode[] }) => {
  const { t } = useTranslation('modelProvider');
  return (
    <AccordionRoot defaultValue={['results']} indicatorPlacement="inline">
      <ProviderSection title={t('menu.results')} value="results">
        {children.length ? (
          children
        ) : (
          <Flexbox align="center" justify="center" padding={16}>
            {t('menu.notFound')}
          </Flexbox>
        )}
      </ProviderSection>
    </AccordionRoot>
  );
};
