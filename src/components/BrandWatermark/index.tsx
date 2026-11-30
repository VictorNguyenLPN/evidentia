'use client';

import { type FlexboxProps } from '@lobehub/ui';
import { Flexbox } from '@lobehub/ui';
import { memo } from 'react';

const BrandWatermark = memo<Omit<FlexboxProps, 'children'>>(({ style, ...rest }) => {
  return (
    <Flexbox
      horizontal
      align={'center'}
      dir={'ltr'}
      flex={'none'}
      style={{
        color: '#8c8c8c',
        fontSize: 12,
        fontWeight: 400,
        lineHeight: 1.4,
        ...style,
      }}
      {...rest}
    >
      <span>Powered by LobeHub</span>
    </Flexbox>
  );
});

export default BrandWatermark;
