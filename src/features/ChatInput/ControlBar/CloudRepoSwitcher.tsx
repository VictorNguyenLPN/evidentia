'use client';

import { Github } from '@lobehub/icons';
import { Button, Flexbox, Icon, Popover, Tooltip } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { CheckIcon, ChevronDownIcon, SquircleDashed } from 'lucide-react';
import { memo, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { usePermission } from '@/hooks/usePermission';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';

import { useTopicRepoSelection } from './useTopicRepoSelection';

const styles = stylex.create({
  button: {
    borderWidth: 0,
    cursor: 'pointer',
    display: 'flex',
    gap: '6px',
    alignItems: 'center',
    paddingBlock: '2px',
    paddingInline: '4px',
    borderRadius: '4px',
    fontFamily: 'inherit',
    fontSize: '12px',
    outline: { 'default': null, ':focus-visible': `2px solid ${cssVar.colorPrimary}` },
    outlineOffset: 2,
    color: cssVar.colorTextSecondary,
    transition: {
      'default': 'background-color 150ms ease',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    backgroundColor: { 'default': 'transparent', ':hover': cssVar.colorFillTertiary },
    backgroundImage: { 'default': null, ':hover': 'none' },
  },
  buttonDisabled: {
    cursor: 'not-allowed',
    opacity: 0.5,
    backgroundColor: { 'default': null, ':hover': 'transparent' },
    backgroundImage: { 'default': null, ':hover': 'none' },
  },
  repoItem: {
    display: 'flex',
    width: '100%',
    justifyContent: 'flex-start',
    height: 'auto',
    cursor: 'pointer',
    paddingBlock: '6px',
    paddingInline: '8px',
    borderRadius: cssVar.borderRadius,
    transition: {
      'default': 'background-color 150ms ease',
      '@media (prefers-reduced-motion: reduce)': 'none',
    },
    backgroundColor: { 'default': null, ':hover': cssVar.colorFillTertiary },
    backgroundImage: { 'default': null, ':hover': 'none' },
  },
  repoLabel: { alignItems: 'center', display: 'flex', gap: 8, minWidth: 0 },
  repoSelected: { backgroundColor: cssVar.colorPrimaryBg, color: cssVar.colorPrimaryText },
  repoMark: { display: 'inline-flex', flex: 'none', justifyContent: 'center', width: 20 },
  repoText: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  repoName: { fontSize: '13px', fontWeight: 500, color: cssVar.colorText },
  repoUrl: {
    overflow: 'hidden',
    fontSize: '11px',
    color: cssVar.colorTextDescription,
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  scrollContainer: { overflowY: 'auto', maxHeight: '360px' },
  sectionTitle: {
    paddingBlockStart: '6px',
    paddingBlockEnd: '2px',
    paddingInline: '8px',
    fontSize: '11px',
    fontWeight: 500,
    color: cssVar.colorTextQuaternary,
  },
});

const getRepoName = (repo: string) => repo.split('/').findLast(Boolean) || repo;

interface CloudRepoSwitcherProps {
  agentId: string;
}

const CloudRepoSwitcher = memo<CloudRepoSwitcherProps>(({ agentId }) => {
  const { t } = useTranslation('chat');
  const [open, setOpen] = useState(false);
  const { allowed: canCreateContent, reason } = usePermission('create_content');

  // Available repos configured on the agent
  const availableRepos: string[] = useAgentStore((s) => {
    const env = agentByIdSelectors.getAgencyConfigById(agentId)(s)?.heterogeneousProvider?.env;
    try {
      return JSON.parse(env?.GITHUB_REPOS ?? '[]');
    } catch {
      return [];
    }
  });

  const { displayRepos, toggleRepo } = useTopicRepoSelection(agentId, canCreateContent);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!canCreateContent) return;

      setOpen(nextOpen);
    },
    [canCreateContent],
  );

  if (availableRepos.length === 0) return null;

  // Button label
  const buttonLabel =
    displayRepos.length === 0
      ? t('heteroAgent.cloudRepo.notSet')
      : displayRepos.length === 1
        ? getRepoName(displayRepos[0])
        : t('heteroAgent.cloudRepo.multiSelected', { count: displayRepos.length });

  const content = (
    <Flexbox gap={4} style={{ minWidth: 280 }}>
      <div {...stylex.props(styles.sectionTitle)}>{t('heteroAgent.cloudRepo.sectionTitle')}</div>
      <div {...stylex.props(styles.scrollContainer)}>
        {availableRepos.map((repo) => {
          const selected = displayRepos.includes(repo);
          return (
            <Button
              block
              aria-label={repo}
              aria-pressed={selected}
              className={stylex.props(styles.repoItem, selected && styles.repoSelected).className}
              disabled={!canCreateContent}
              key={repo}
              type="text"
              onClick={() => void toggleRepo(repo)}
            >
              <span {...stylex.props(styles.repoLabel)}>
                <span aria-hidden {...stylex.props(styles.repoMark)}>
                  {selected && <Icon icon={CheckIcon} size={14} />}
                </span>
                <Github size={16} style={{ color: cssVar.colorTextTertiary, flex: 'none' }} />
                <span {...stylex.props(styles.repoText)}>
                  <span {...stylex.props(styles.repoName)}>{getRepoName(repo)}</span>
                  <span {...stylex.props(styles.repoUrl)}>{repo}</span>
                </span>
              </span>
            </Button>
          );
        })}
      </div>
    </Flexbox>
  );

  const button = (
    <button
      aria-expanded={open}
      aria-label={t('heteroAgent.cloudRepo.sectionTitle') + ', ' + buttonLabel}
      disabled={!canCreateContent}
      type="button"
      {...stylex.props(styles.button, !canCreateContent && styles.buttonDisabled)}
    >
      {displayRepos.length > 0 ? <Github size={14} /> : <Icon icon={SquircleDashed} size={14} />}
      <span>{buttonLabel}</span>
      <Icon icon={ChevronDownIcon} size={12} />
    </button>
  );

  if (!canCreateContent)
    return (
      <Tooltip title={reason}>
        <div>{button}</div>
      </Tooltip>
    );

  return (
    <Popover
      content={content}
      open={canCreateContent && open}
      placement="bottomLeft"
      styles={{ content: { padding: 4 } }}
      trigger="click"
      onOpenChange={handleOpenChange}
    >
      {button}
    </Popover>
  );
});

CloudRepoSwitcher.displayName = 'CloudRepoSwitcher';

export { CloudRepoSwitcher };
