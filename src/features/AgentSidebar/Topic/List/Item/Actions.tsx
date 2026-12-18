import { ActionIcon, DropdownMenu } from '@lobehub/ui';
import { Archive, ArchiveRestore, MoreHorizontalIcon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCloseMobileNavDrawer } from '@/features/NavPanel/MobileDrawerContext';
import { useOverlayDropdownPortalProps } from '@/features/NavPanel/OverlayContainer';

import { type TopicItemDropdownMenuProps, useTopicItemDropdownMenu } from './useDropdownMenu';

interface ActionsProps extends TopicItemDropdownMenuProps {
  /** Only the sidebar row opts in to the inline archive icon — headers keep the menu. */
  showInlineArchive?: boolean;
}

const Actions = memo<ActionsProps>(
  ({ completionLabel, fav, id, showInlineArchive, status, title }) => {
    const { t } = useTranslation('topic');
    const { canInlineArchive, dropdownMenu, isCompleted, toggleCompleted } =
      useTopicItemDropdownMenu({ completionLabel, fav, id, status, title });
    const dropdownPortalProps = useOverlayDropdownPortalProps();
    const inDrawer = !!useCloseMobileNavDrawer();
    const archiveLabel = t(isCompleted ? 'actions.unmarkCompleted' : 'actions.markCompleted');

    return (
      <>
        {!inDrawer && showInlineArchive && canInlineArchive && (
          <ActionIcon
            aria-description={title}
            aria-label={archiveLabel}
            icon={isCompleted ? ArchiveRestore : Archive}
            size={'small'}
            title={archiveLabel}
            onClick={() => void toggleCompleted()}
          />
        )}
        <DropdownMenu items={dropdownMenu} portalProps={dropdownPortalProps}>
          <ActionIcon
            aria-description={title}
            aria-label={t('actions.more')}
            icon={MoreHorizontalIcon}
            size={'small'}
            title={t('actions.more')}
          />
        </DropdownMenu>
      </>
    );
  },
);

export { Actions };
