import { memo } from 'react';

import type { HomeMode } from '../types';

interface ModeSelectProps {
  onChange: (mode: HomeMode) => void;
  value: HomeMode;
}

const ModeSelect = memo<ModeSelectProps>(() => null);

export { ModeSelect };
