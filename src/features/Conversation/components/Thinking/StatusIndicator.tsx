import { cssVar, Icon, Spin } from '@lobehub/ui';
import { Brain } from 'lucide-react';
import { memo } from 'react';

import { StepStatusBox } from '../StepStatusBox';

interface StatusIndicatorProps {
  thinking?: boolean;
}

const StatusIndicator = memo<StatusIndicatorProps>(({ thinking }) => (
  <StepStatusBox>
    {thinking ? (
      <Spin size="small" style={{ color: cssVar.colorTextSecondary }} />
    ) : (
      <Icon color={cssVar.colorTextSecondary} icon={Brain} />
    )}
  </StepStatusBox>
));

export { StatusIndicator };
