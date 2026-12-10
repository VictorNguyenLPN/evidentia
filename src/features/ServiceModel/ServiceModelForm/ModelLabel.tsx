import { Flexbox, Text } from '@lobehub/ui';
import * as stylex from '@stylexjs/stylex';

import { ModelIcon } from '@/components/LobeIcons';

import { styles } from './style';

interface ModelLabelProps {
  /** Secondary text next to the model name. */
  hint?: string;
  model: string;
  name: string;
}

const ModelLabel = ({ hint, model, name }: ModelLabelProps) => (
  <Flexbox horizontal align={'center'} gap={8} style={{ maxWidth: '100%', minWidth: 0 }}>
    <Flexbox horizontal align={'center'} gap={8} style={{ minWidth: 0 }}>
      <ModelIcon model={model} size={16} type={'avatar'} />
      <Text ellipsis>{name}</Text>
    </Flexbox>
    {hint && <span {...stylex.props(styles.hint)}>{hint}</span>}
  </Flexbox>
);

export { ModelLabel };
