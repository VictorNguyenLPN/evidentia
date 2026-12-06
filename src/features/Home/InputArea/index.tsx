import { createStaticStyles, Flexbox } from '@lobehub/ui';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useUploadFiles } from '@/components/DragUploadZone';
import { useInitAgentConfig } from '@/hooks/useInitAgentConfig';
import { useAgentStore } from '@/store/agent';
import { agentByIdSelectors } from '@/store/agent/selectors';
import { useDensity } from '@/styles/density';

import type { HomeMode } from '../types';
import { HOME_INPUT_METRICS, HOME_UPLOAD_CONTEXT_KEY } from './constants';
import { EditorSlot } from './EditorSlot';
import { InputDragUpload } from './InputDragUpload';
import { useSend } from './useSend';

const styles = createStaticStyles(({ css }) => ({
  inputSlot: css`
    width: 100%;
    min-height: ${HOME_INPUT_METRICS.loose.reservedHeight}px;

    html[data-density='compact'] & {
      min-height: ${HOME_INPUT_METRICS.compact.reservedHeight}px;
    }
  `,
}));

interface InputAreaProps {
  inputValue: string;
  mode: HomeMode;
  onInputValueChange: (value: string) => void;
  onModeChange: (mode: HomeMode) => void;
  showNewModelShortcuts?: boolean;
}

const InputArea = ({ inputValue, mode, onInputValueChange, onModeChange }: InputAreaProps) => {
  const { t } = useTranslation('home');

  const { density } = useDensity();
  const { agentId, contextSelectionKey, loading, send } = useSend(mode);
  // Mount the config sync so `internal_refreshAgentConfig`'s revalidation has
  // a listener after toggleFile / toggleKnowledgeBase — otherwise the Library
  // submenu doesn't reflect server-side toggles. Pass `agentId` explicitly so
  // AgentSelect switches refetch too.
  useInitAgentConfig(agentId);
  // Use the "config absent from agentMap" loading shape (same as Memory /
  // Search / History) instead of SWR's `isLoading`, which would flash on
  // every mount-time revalidation even when inbox data is already cached.
  const isAgentConfigLoading = useAgentStore((s) =>
    agentByIdSelectors.isAgentConfigLoadingById(agentId ?? '')(s),
  );
  const chatInputRef = useRef<HTMLDivElement>(null);

  // Get agent's model info for vision support check. Falls back to an empty
  // id while the agent id resolves; the selectors return DEFAULT_MODEL /
  // DEFAULT_PROVIDER for unknown ids.
  const resolvedAgentId = agentId ?? '';
  const model = useAgentStore((s) => agentByIdSelectors.getAgentModelById(resolvedAgentId)(s));
  const provider = useAgentStore((s) =>
    agentByIdSelectors.getAgentModelProviderById(resolvedAgentId)(s),
  );
  const { handleUploadFiles } = useUploadFiles({
    agentId: resolvedAgentId,
    contextKey: HOME_UPLOAD_CONTEXT_KEY,
    model,
    provider,
  });

  const placeholder = t('legal.placeholder');

  const editorSlot = (
    <div className={styles.inputSlot}>
      <EditorSlot
        agentId={agentId}
        contextSelectionKey={contextSelectionKey}
        initialValue={inputValue}
        isAgentConfigLoading={isAgentConfigLoading}
        loading={loading}
        mode={mode}
        placeholder={placeholder}
        send={send}
        onModeChange={onModeChange}
        onValueChange={onInputValueChange}
      />
    </div>
  );

  return (
    <Flexbox>
      <Flexbox ref={chatInputRef}>
        <InputDragUpload
          radius={HOME_INPUT_METRICS[density].radius}
          style={{ position: 'relative', zIndex: 1 }}
          onUploadFiles={handleUploadFiles}
        >
          {editorSlot}
        </InputDragUpload>
      </Flexbox>
    </Flexbox>
  );
};

export { InputArea };
