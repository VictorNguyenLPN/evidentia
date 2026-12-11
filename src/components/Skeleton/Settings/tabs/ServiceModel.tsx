import { EVIDENTIA_SERVICE_MODEL_ROLES } from '@lobechat/types';
import { Flexbox, Skeleton } from '@lobehub/ui';
import { Form, useForm } from '@lobehub/ui/form';
import * as stylex from '@stylexjs/stylex';

import { FORM_STYLE } from '@/const/layoutTokens';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';
import { densityVars } from '@/styles/densityVars';

import { SettingsSectionSkeleton } from '../Section';
import { useSkeletonText } from '../useSkeletonText';
import type { SettingsTabSkeleton } from './types';

const styles = stylex.create({
  model: { flexGrow: '2', flexShrink: '1', flexBasis: '210px', minWidth: 0 },
  provider: { flexGrow: '1', flexShrink: '1', flexBasis: '150px', minWidth: 0 },
});

export const ImageSettingsSkeleton = () => {
  const text = useSkeletonText('setting');

  return (
    <SettingsSectionSkeleton
      groups={[
        {
          control: { height: 32, width: 335 },
          labels: [text('settingImage.defaultCount.label', 96)],
          rows: 1,
          title: text('settingImage.defaultCount.title', 32, 18),
        },
      ]}
    />
  );
};

export const ServiceModelFormSkeleton = () => {
  const form = useForm();
  const text = useSkeletonText('setting');
  const mobile = useIsMobileWeb();

  return (
    <Form
      aria-busy
      collapsible={false}
      form={form}
      itemsType="group"
      variant="filled"
      items={EVIDENTIA_SERVICE_MODEL_ROLES.map((role) => ({
        children: (
          <Flexbox paddingBlock={12}>
            <Flexbox horizontal gap={8} width="100%" wrap="wrap">
              <Skeleton
                className={stylex.props(styles.provider).className}
                style={{ minHeight: mobile ? 44 : densityVars.controlHeight }}
              />
              <Skeleton
                className={stylex.props(styles.model).className}
                style={{ minHeight: mobile ? 48 : densityVars.controlHeight }}
              />
            </Flexbox>
          </Flexbox>
        ),
        desc: text(`serviceModel.role.${role}.desc`, 200, 12),
        title: text(`serviceModel.role.${role}.title`, 110, 18),
      }))}
      {...FORM_STYLE}
    />
  );
};

export const ServiceModelSkeleton: SettingsTabSkeleton = { Body: ServiceModelFormSkeleton };
