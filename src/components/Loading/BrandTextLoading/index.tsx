import { BRANDING_DESCRIPTION, BRANDING_NAME } from '@lobechat/business-const';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import { BrandWatermark } from '@/components/BrandWatermark';

const styles = stylex.create({
  container: {
    alignItems: 'center',
    color: cssVar.colorText,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    height: '100dvh',
    justifyContent: 'center',
    padding: 16,
    textAlign: 'center',
    width: '100%',
  },
  name: { fontSize: 28, fontWeight: 900, letterSpacing: '0.2em', lineHeight: 1.2 },
  description: { color: cssVar.colorTextSecondary, fontSize: 13, lineHeight: 1.4 },
});

interface BrandTextLoadingProps {
  debugId: string;
}

const BrandTextLoading = (_props: BrandTextLoadingProps) => (
  <div role="status" {...stylex.props(styles.container)}>
    <span {...stylex.props(styles.name)}>{BRANDING_NAME}</span>
    <span {...stylex.props(styles.description)}>{BRANDING_DESCRIPTION}</span>
    <BrandWatermark style={{ marginTop: 6 }} />
  </div>
);

export { BrandTextLoading };
