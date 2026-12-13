import {
  ActionIcon,
  type ActionIconGroupItemType,
  Button,
  createModal,
  Descriptions,
  type DropdownItem,
  DropdownMenu,
  ModalFooter,
  Switch,
  useModalContext,
} from '@lobehub/ui';
import { EllipsisIcon, Settings2Icon, SparklesIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ModalBody, ModalSection } from '@/components/ModalLayout';
import { formatPageEditorInfoTime } from '@/features/PageEditor/formatPageEditorInfoTime';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { useHeaderActionSize } from '@/styles/density';

interface PageSettingsProps {
  actions?: DropdownItem[];
  onToggleCopilot?: () => void;
  title: string;
  updatedAt?: Date | string;
}

const isPageAction = (item: DropdownItem): item is ActionIconGroupItemType =>
  !!item &&
  (item.type === undefined || item.type === 'item') &&
  !('children' in item) &&
  'onClick' in item;

const PageSettingsContent = ({ actions, onToggleCopilot, title, updatedAt }: PageSettingsProps) => {
  const { i18n, t } = useTranslation(['file', 'chat', 'common']);
  const { close } = useModalContext();
  const wide = useGlobalStore(systemStatusSelectors.wideScreen);
  const toggleWide = useGlobalStore((s) => s.toggleWideScreen);
  const time = formatPageEditorInfoTime(updatedAt, i18n.resolvedLanguage || i18n.language);
  const showWidth = actions?.some((item) => item?.key === 'full-width');
  const menu = actions?.filter((item) => item?.key !== 'full-width' && item?.key !== 'page-info');
  if (menu?.[0]?.type === 'divider') menu.shift();
  if (menu?.at(-1)?.type === 'divider') menu.pop();
  const widthLabel = t('viewMode.fullWidth', { ns: 'chat' });

  return (
    <>
      <ModalBody>
        <ModalSection heading={t('pageEditor.settings.details')}>
          <Descriptions
            colon={false}
            column={1}
            items={[
              { children: title, key: 'title', label: t('docs.home.columns.title') },
              ...(time
                ? [
                    {
                      children: time,
                      key: 'updated',
                      label: t('docs.sectionView.sortBy.updatedAt'),
                    },
                  ]
                : []),
            ]}
          />
        </ModalSection>
        {showWidth && (
          <ModalSection heading={widthLabel}>
            <Switch aria-label={widthLabel} checked={wide} onChange={toggleWide} />
          </ModalSection>
        )}
      </ModalBody>
      <ModalFooter>
        <Button onClick={close}>{t('close', { ns: 'common' })}</Button>
        {onToggleCopilot && (
          <Button
            icon={SparklesIcon}
            size="small"
            onClick={() => {
              close();
              onToggleCopilot();
            }}
          >
            {t('pageEditor.copilot.toggle')}
          </Button>
        )}
        {!!menu?.length && (
          <DropdownMenu
            items={menu.map((item): DropdownItem => {
              if (!isPageAction(item)) return item;
              const onClick = item.onClick;
              const action: ActionIconGroupItemType = {
                ...item,
                onClick: (event) => {
                  close();
                  onClick?.(event);
                },
              };
              return action;
            })}
          >
            <Button icon={EllipsisIcon} size="small">
              {t('pageEditor.settings.actions')}
            </Button>
          </DropdownMenu>
        )}
      </ModalFooter>
    </>
  );
};

export const PageSettingsButton = (props: PageSettingsProps) => {
  const { t } = useTranslation('file');
  const size = useHeaderActionSize(true);
  const label = t('pageEditor.settings.title');
  return (
    <ActionIcon
      aria-label={label}
      icon={Settings2Icon}
      size={size}
      title={label}
      onClick={() =>
        createModal({
          content: <PageSettingsContent {...props} />,
          footer: null,
          title: label,
          width: 'min(92vw, 480px)',
        })
      }
    />
  );
};
