import { Flexbox, Icon, Text } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { Globe } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { ApprovalDecisionControls } from '../components/ApprovalDecisionControls';
import { StepStatusBox } from '../components/StepStatusBox';
import { styles as interventionStyles } from '../InterventionBar/style';
import type { PendingWebSearchConsent, WebSearchChoice } from './request';

const choices = [
  { confirm: 'searchOnce', id: 'once', label: 'allowOnce' },
  { confirm: 'searchInChat', id: 'chat', label: 'allowChat' },
  { confirm: 'skipAndContinue', id: 'declined', label: 'skip' },
] as const;

const styles = stylex.create({
  details: { color: cssVar.colorTextSecondary },
  query: {
    borderInlineStartColor: cssVar.colorBorder,
    borderInlineStartStyle: 'solid',
    borderInlineStartWidth: '2px',
    color: cssVar.colorText,
    marginBlockEnd: 0,
    marginBlockStart: '6px',
    overflowWrap: 'anywhere',
    paddingInlineStart: 10,
  },
  summary: { cursor: 'pointer' },
});

export function WebSearchApprovalCard({
  actionsPortalTarget,
  pending,
}: {
  actionsPortalTarget: HTMLDivElement | null;
  pending: PendingWebSearchConsent;
}) {
  const { t } = useTranslation('chat');
  const [selected, setSelected] = useState<WebSearchChoice>('once');
  const action = choices.find(({ id }) => id === selected) ?? choices[0];
  const title = t('webSearchConsent.title');
  const actions = (
    <ApprovalDecisionControls
      choice={selected}
      choices={choices.map(({ id, label }) => ({ id, label: t(`webSearchConsent.${label}`) }))}
      label={title}
      submitLabel={t(`webSearchConsent.${action.confirm}`)}
      submitting={pending.submitting}
      onChoiceChange={setSelected}
      onSubmit={() => pending.choose(selected)}
    />
  );

  return (
    <Flexbox gap={8} {...stylex.props(interventionStyles.content)}>
      <Flexbox horizontal align="center" gap={6}>
        <StepStatusBox>
          <Icon color={cssVar.colorTextSecondary} icon={Globe} />
        </StepStatusBox>
        <Text strong>{title}</Text>
      </Flexbox>
      <Text type="secondary">{t('webSearchConsent.description')}</Text>
      {pending.reason && <Text type="secondary">{pending.reason}</Text>}
      <details open {...stylex.props(styles.details)}>
        <summary {...stylex.props(styles.summary)}>{t('webSearchConsent.proposedQuery')}</summary>
        <p {...stylex.props(styles.query)}>{pending.query}</p>
      </details>
      {actionsPortalTarget ? createPortal(actions, actionsPortalTarget) : actions}
    </Flexbox>
  );
}
