'use client';

import { Flexbox } from '@lobehub/ui';
import {
  HardDriveIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  type LucideIcon,
  ScaleIcon,
  ServerIcon,
} from 'lucide-react';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { useActiveWorkspaceId } from '@/business/client/hooks/useActiveWorkspaceId';
import { useActiveWorkspaceSlug } from '@/business/client/hooks/useActiveWorkspaceSlug';
import { NavItem } from '@/features/NavPanel/components/NavItem';
import { useNavItemMetrics } from '@/features/NavPanel/density';
import { useResourceManagerStore } from '@/features/ResourceManager/store';
import { useWorkspaceAwareNavigate } from '@/features/Workspace/useWorkspaceAwareNavigate';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';
import { useActiveLocation } from '@/hooks/useActiveLocation';
import { serverConfigSelectors, useServerConfigStore } from '@/store/serverConfig';

import {
  type DocsSection,
  DRIVE_PATH,
  LIBRARY_INDEX_PATH,
  resolveDocsSection,
  RESOURCE_HOME_PATH,
  SANDBOX_STORAGE_PATH,
  SHARED_LEGAL_PATH,
} from '../../paths';

interface SectionItem {
  icon: LucideIcon;
  key: DocsSection;
  title: string;
  url: string;
}

/**
 * The Docs sections. Each owns a clearly separate pool — recent activity,
 * every uploaded file, the cloud sandbox's drives, libraries, Agent output —
 * instead of one mixed list of file types, libraries and business entities.
 */
const CategoryMenu = memo(() => {
  const { t } = useTranslation('file');
  const { panelPaddingInline } = useNavItemMetrics();
  const setMode = useResourceManagerStore((s) => s.setMode);
  const navigate = useWorkspaceAwareNavigate();
  const location = useActiveLocation();
  // The real href carries the workspace prefix too, so a middle-click or
  // "open in new tab" stays in the same workspace as a plain click.
  const workspaceSlug = useActiveWorkspaceSlug();
  const activeSection = resolveDocsSection(location.pathname);

  // A workspace always has sandbox drives; a personal account has one only
  // where the drive service runs — a self-hosted deployment has none.
  const workspaceId = useActiveWorkspaceId();
  const enableBusinessFeatures = useServerConfigStore(serverConfigSelectors.enableBusinessFeatures);
  const showSandboxStorage = !!workspaceId || enableBusinessFeatures;

  const items = useMemo<SectionItem[]>(
    () => [
      {
        icon: LayoutDashboardIcon,
        key: 'home',
        title: t('docs.section.overview'),
        url: RESOURCE_HOME_PATH,
      },
      { icon: HardDriveIcon, key: 'drive', title: t('docs.section.drive'), url: DRIVE_PATH },
      {
        icon: ScaleIcon,
        key: 'laws',
        title: t('docs.section.sharedLegal'),
        url: SHARED_LEGAL_PATH,
      },
      ...(showSandboxStorage
        ? [
            {
              icon: ServerIcon,
              key: 'sandboxStorage' as const,
              title: t('docs.section.sandboxStorage'),
              url: SANDBOX_STORAGE_PATH,
            },
          ]
        : []),
      {
        icon: LibraryBigIcon,
        key: 'library',
        title: t('docs.section.library'),
        url: LIBRARY_INDEX_PATH,
      },
    ],
    [showSandboxStorage, t],
  );

  return (
    <Flexbox gap={1} paddingInline={panelPaddingInline}>
      {items.map((item) => (
        <Link
          key={item.key}
          to={buildWorkspaceAwarePath(item.url, workspaceSlug)}
          onClick={(e) => {
            e.preventDefault();
            setMode('explorer');
            navigate(item.url);
          }}
        >
          <NavItem active={activeSection === item.key} icon={item.icon} title={item.title} />
        </Link>
      ))}
    </Flexbox>
  );
});

CategoryMenu.displayName = 'CategoryMenu';

export { CategoryMenu };
