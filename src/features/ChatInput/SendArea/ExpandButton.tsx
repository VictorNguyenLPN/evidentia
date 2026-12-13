import { ActionIcon } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';
import { Maximize2Icon, Minimize2Icon } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { useChatInputStore } from '@/features/ChatInput/store';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { usePermission } from '@/hooks/usePermission';

import { composerHoverMarker } from '../markers.stylex';

const styles = stylex.create({
  revealOnComposerHover: {
    opacity: {
      default: null,
      [stylex.when.ancestor(':not(:hover):not(:focus-within)', composerHoverMarker)]: 0,
      [stylex.when.ancestor(':hover', composerHoverMarker)]: 1,
    },
  },
});

const ExpandButton = memo(() => {
  const { t } = useTranslation('editor');
  const mobile = useIsMobileWeb();
  const [expand, setExpand, editor] = useChatInputStore((s) => [s.expand, s.setExpand, s.editor]);
  const { allowed: canUseChatInputAction, reason } = usePermission('create_content');
  const label = t(expand ? 'actions.expand.off' : 'actions.expand.on');
  return (
    <ActionIcon
      aria-label={label}
      className={stylex.props(!mobile && !expand && styles.revealOnComposerHover).className}
      disabled={!canUseChatInputAction}
      icon={expand ? Minimize2Icon : Maximize2Icon}
      size={{ blockSize: 32, size: 16, strokeWidth: 2.3 }}
      title={canUseChatInputAction ? label : reason}
      style={{
        zIndex: 10,
      }}
      onClick={() => {
        if (!canUseChatInputAction) return;
        setExpand?.(!expand);
        editor?.focus();
      }}
    />
  );
});

ExpandButton.displayName = 'ExpandButton';

export { ExpandButton };
