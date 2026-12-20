'use client';

import { validateVideoFileSize } from '@lobechat/utils/client';
import { createModal, Icon, type MenuInfo, toast, Upload } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import {
  CheckIcon,
  FileUp,
  Folder,
  LibraryBig,
  PlusIcon,
  Settings2Icon,
  TypeIcon,
} from 'lucide-react';
import { createContext, memo, Suspense, use, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useMediaUploadAbility } from '@/hooks/useMediaUploadAbility';
import { useGlobalStore } from '@/store/global';
import { systemStatusSelectors } from '@/store/global/selectors';
import { useDensityTokens } from '@/styles/density';
import { densityTokens } from '@/styles/density.stylex';

import { useAgentId } from '../../hooks/useAgentId';
import { useChatInputResourceAccess } from '../../hooks/useChatInputResourceAccess';
import { useChatInputUpload } from '../../hooks/useChatInputUpload';
import { useEffectiveModel } from '../../hooks/useEffectiveModel';
import { useLargeFileLocalPath } from '../../hooks/useLargeFileLocalPath';
import { useChatInputStore } from '../../store';
import { type ActionDropdownMenuItems } from '../components/ActionDropdown';
import { ChatInputAction } from '../components/ChatInputAction';
import { LibraryPicker } from './LibraryPicker';

const styles = stylex.create({
  activeLabel: {
    display: 'flex',
    gap: densityTokens['--lobe-density-section-gap'],
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    color: 'inherit',
  },
  activeLabelText: {
    overflow: 'hidden',
    minWidth: '0',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
});

const ChooseProjectContext = createContext<(() => void) | undefined>(undefined);

const usePlusMenuItems = ({ close }: { close: () => void }): ActionDropdownMenuItems => {
  const { t } = useTranslation(['chat', 'home']);
  const { t: tEditor } = useTranslation('editor');
  const { t: tSetting } = useTranslation('setting');
  const agentId = useAgentId();
  const { canConfigureResource } = useChatInputResourceAccess();
  const onChooseProject = use(ChooseProjectContext);

  const upload = useChatInputUpload();

  const { model, provider } = useEffectiveModel(agentId);
  const [showRightPanel, workingSidebarTab, openWorkingSidebar, toggleRightPanel] = useGlobalStore(
    (s) => [
      systemStatusSelectors.showRightPanel(s),
      s.status.workingSidebarTab,
      s.openWorkingSidebar,
      s.toggleRightPanel,
    ],
  );
  const isParamsPanelActive = Boolean(showRightPanel) && workingSidebarTab === 'params';

  const [showTypoBar, setShowTypoBar] = useChatInputStore((s) => [s.showTypoBar, s.setShowTypoBar]);
  const editor = useChatInputStore((s) => s.editor);
  const routeLargeFilesToLocalPaths = useLargeFileLocalPath(agentId, editor);
  const { canUploadImage, canUploadVideo, canUploadAudio } = useMediaUploadAbility(
    model,
    provider,
    agentId,
  );
  const contextKey = useChatInputStore((s) => s.contextSelectionKey);

  const handleToggleParams = useCallback(() => {
    close();
    if (isParamsPanelActive) {
      toggleRightPanel(false);
      return;
    }
    openWorkingSidebar('params');
  }, [close, isParamsPanelActive, openWorkingSidebar, toggleRightPanel]);

  const items = useMemo<ActionDropdownMenuItems>(() => {
    const renderActive = (label: string, active: boolean) =>
      active ? (
        <div {...stylex.props(styles.activeLabel)}>
          <span {...stylex.props(styles.activeLabelText)}>{label}</span>
          <Icon icon={CheckIcon} size={14} />
        </div>
      ) : (
        label
      );

    const uploadItems: ActionDropdownMenuItems = [
      {
        closeOnClick: false,
        // Match the 20px file/library icons below so the label lines up with those rows.
        icon: <Icon icon={FileUp} size={20} />,
        key: 'upload-file-or-image',
        label: (
          <>
            {t('upload.action.fileOrImageUpload')}
            <Upload
              multiple
              openFileDialogOnClick={false}
              style={{ display: 'none' }}
              beforeUpload={(file) => {
                if (file.type.startsWith('image') && !canUploadImage) return false;
                if (file.type.startsWith('video') && !canUploadVideo) return false;
                if (file.type.startsWith('audio') && !canUploadAudio) return false;
                const validation = validateVideoFileSize(file);
                if (!validation.isValid) {
                  toast.error(
                    t('upload.validation.videoSizeExceeded', {
                      actualSize: validation.actualSize,
                      maxSize: validation.maxSize,
                    }),
                  );
                  return false;
                }
                return true;
              }}
              onFiles={async (files) => {
                close();
                editor?.focus();
                const filesToUpload = routeLargeFilesToLocalPaths(files);
                if (filesToUpload.length > 0) await upload(filesToUpload, agentId);
              }}
            />
          </>
        ),
        onClick: ({ domEvent }: MenuInfo) => {
          // The menu row is the file picker trigger for both pointer and keyboard activation.
          const item = domEvent.currentTarget;
          if (!(item instanceof HTMLElement)) return;
          const input = item.querySelector<HTMLInputElement>('input[type="file"]');
          if (domEvent.target !== input) input?.click();
        },
      },
    ];

    if (contextKey) {
      uploadItems.push({
        icon: <Icon icon={LibraryBig} size={20} />,
        key: 'library',
        label: t('plus.library'),
        onClick: () => {
          close();
          createModal({
            content: <LibraryPicker contextKey={contextKey} />,
            footer: null,
            title: t('plus.library'),
            width: 600,
          });
        },
      });
    }

    // Formatting toolbar is always available; advanced params only when the
    // user can configure resources.
    const formatItems: ActionDropdownMenuItems = [
      // Formatting toolbar toggle — trailing switch; toggle by clicking the switch or the whole row
      {
        checked: Boolean(showTypoBar),
        icon: TypeIcon,
        key: 'typo',
        label: tEditor('actions.typobar.title'),
        onCheckedChange: (checked: boolean) => setShowTypoBar(checked),
        type: 'switch',
      },
      // Advanced parameter settings — only when resources can be configured.
      ...(canConfigureResource
        ? [
            {
              icon: Settings2Icon,
              key: 'params',
              label: renderActive(tSetting('settingModel.params.title'), isParamsPanelActive),
              onClick: handleToggleParams,
            } as ActionDropdownMenuItems[number],
          ]
        : []),
    ];

    const projectItems: ActionDropdownMenuItems = onChooseProject
      ? [
          {
            icon: Folder,
            key: 'choose-project',
            label: t('home:legal.mode.workInProject'),
            onClick: () => {
              close();
              onChooseProject();
            },
          },
        ]
      : [];

    const menuGroups = [uploadItems, projectItems, formatItems];
    return menuGroups
      .filter((group) => group.length > 0)
      .flatMap((group, index) => (index === 0 ? group : [{ type: 'divider' as const }, ...group]));
  }, [
    agentId,
    canConfigureResource,
    canUploadImage,
    canUploadVideo,
    canUploadAudio,
    contextKey,
    editor,
    handleToggleParams,
    isParamsPanelActive,
    setShowTypoBar,
    showTypoBar,
    onChooseProject,
    t,
    tEditor,
    tSetting,
    upload,
    routeLargeFilesToLocalPaths,
    close,
  ]);

  return items;
};

const PlusAction = memo(() => {
  const { t } = useTranslation('chat');
  const { controlHeight, iconSize } = useDensityTokens();
  const onChooseProject = use(ChooseProjectContext);
  const composerRef = useChatInputStore((s) => s.slashMenuRef);
  const anchor = onChooseProject && typeof composerRef === 'object' ? composerRef : undefined;

  return (
    <ChatInputAction
      aria-label={t('plus.contextTooltip')}
      icon={PlusIcon}
      size={{ blockSize: controlHeight, borderRadius: controlHeight / 2, size: iconSize }}
      title={t('plus.contextTooltip')}
      tooltipProps={{ placement: 'top' }}
      dropdown={{
        menu: {
          style: anchor ? { width: 'min(var(--anchor-width), var(--available-width))' } : undefined,
          useItems: usePlusMenuItems,
        },
        minWidth: anchor ? undefined : 196,
        placement: onChooseProject ? 'bottomLeft' : 'topLeft',
        positionerProps: anchor ? { align: 'start', anchor, sideOffset: 8 } : undefined,
      }}
    />
  );
});

PlusAction.displayName = 'PlusAction';

const Plus = ({ onChooseProject }: { onChooseProject?: () => void }) => {
  const { controlHeight, iconSize } = useDensityTokens();

  return (
    <Suspense
      fallback={
        <ChatInputAction
          disabled
          icon={PlusIcon}
          size={{ blockSize: controlHeight, borderRadius: controlHeight / 2, size: iconSize }}
          title=""
        />
      }
    >
      <ChooseProjectContext value={onChooseProject}>
        <PlusAction />
      </ChooseProjectContext>
    </Suspense>
  );
};

export { Plus };
