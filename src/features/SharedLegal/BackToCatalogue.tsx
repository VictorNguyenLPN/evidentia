import { Icon } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { ArrowLeftIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';

import { SHARED_LEGAL_PATH } from '@/features/ResourceLibraries/paths';
import { buildWorkspaceAwarePath } from '@/features/Workspace/workspaceAwarePath';

const styles = stylex.create({
  link: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
});

export const BackToCatalogue = () => {
  const { t } = useTranslation('file');
  const { search } = useLocation();
  const { workspaceSlug } = useParams();
  const label = t('sharedLegal.backToCatalogue');
  return (
    <Link
      {...stylex.props(styles.link)}
      aria-label={label}
      title={label}
      to={{ pathname: buildWorkspaceAwarePath(SHARED_LEGAL_PATH, workspaceSlug), search }}
    >
      <Icon icon={ArrowLeftIcon} size={18} />
    </Link>
  );
};
