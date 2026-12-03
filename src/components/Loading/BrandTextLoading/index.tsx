import { BRANDING_DESCRIPTION, BRANDING_NAME } from '@lobechat/business-const';
// oxlint-disable-next-line stylex-migration/no-emotion-styles -- BrandLoading renders its svg without a slot
import { createStaticStyles } from '@lobehub/ui';
import { BrandLoading, LobeHubText } from '@lobehub/ui/brand';
import * as stylex from '@stylexjs/stylex';

import { BrandWatermark } from '@/components/BrandWatermark';
import { isCustomBranding } from '@/const/version';

const fallback = createStaticStyles(({ css }) => ({
  brand: css`
    display: flex;
    gap: 12px;
    align-items: center;

    color: var(--brand-text-color);

    opacity: 0.6;

    .lobe-brand-loading {
      display: block;
      color: inherit;
    }
  `,
  container: css`
    --brand-text-color: var(--colorText, #1f1f1f);
    --brand-desc-color: var(--colorTextSecondary, #595959);
    --brand-muted-color: var(--colorTextSecondary, #8c8c8c);
    --brand-border-color: var(--colorBorder, #d9d9d9);
    --brand-tag-bg: var(--colorFillTertiary, rgb(0 0 0 / 4%));

    display: flex;
    flex-direction: column;
    gap: 12px;
    align-items: center;
    justify-content: center;

    width: 100%;
    height: 100vh;
    height: 100dvh;

    [data-theme='dark'] & {
      --brand-text-color: var(--colorText, #f0f0f0);
      --brand-desc-color: var(--colorTextSecondary, #a6a6a6);
      --brand-muted-color: var(--colorTextSecondary, #a6a6a6);
      --brand-border-color: var(--colorBorder, #424242);
      --brand-tag-bg: var(--colorFillTertiary, rgb(255 255 255 / 8%));
    }
  `,
  debugRow: css`
    display: flex;
    gap: 8px;
    align-items: center;

    font-size: 12px;
    color: var(--brand-muted-color);

    code {
      font-family:
        ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New',
        monospace;
    }
  `,
  debugTag: css`
    display: inline-flex;
    align-items: center;

    padding-block: 2px;
    padding-inline: 8px;
    border-radius: 6px;

    background: var(--brand-tag-bg);

    code {
      color: var(--brand-text-color);
    }
  `,
}));

const loadingPulse = stylex.keyframes({
  '0%': { opacity: 0.55 },
  '50%': { opacity: 1 },
  '100%': { opacity: 0.55 },
});

const stylesAtomic = stylex.create({
  brandDesc: {
    color: 'var(--brand-desc-color)',
    fontSize: '13px',
    fontWeight: 500,
    letterSpacing: '0.02em',
    lineHeight: 1.4,
    textAlign: 'center',
    userSelect: 'none',
  },
  brandName: {
    color: 'var(--brand-text-color)',
    fontSize: '28px',
    fontWeight: 900,
    letterSpacing: '0.2em',
    lineHeight: 1.2,
    userSelect: 'none',
  },
  brandStack: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '6px',
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    textAlign: 'center',
    animationName: { 'default': loadingPulse, '@media (prefers-reduced-motion: reduce)': 'none' },
    animationDuration: { 'default': '1.8s', '@media (prefers-reduced-motion: reduce)': '0s' },
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: {
      'default': 'infinite',
      '@media (prefers-reduced-motion: reduce)': 1,
    },
  },
  debug: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '4px',
    padding: '16px',
  },
  debugHint: { fontSize: '12px', color: 'var(--brand-muted-color)' },
});

interface BrandTextLoadingProps {
  debugId: string;
}

const BrandTextLoading = ({ debugId }: BrandTextLoadingProps) => {
  if (isCustomBranding)
    return (
      <div className={fallback.container}>
        <div aria-label="Loading" role="status" {...stylex.props(stylesAtomic.brandStack)}>
          <span {...stylex.props(stylesAtomic.brandName)}>{BRANDING_NAME}</span>
          <span {...stylex.props(stylesAtomic.brandDesc)}>{BRANDING_DESCRIPTION}</span>
          <BrandWatermark style={{ marginTop: 6 }} />
        </div>
      </div>
    );

  const showDebug = process.env.NODE_ENV === 'development' && debugId;

  return (
    <div className={fallback.container}>
      <div aria-label="Loading" className={fallback.brand} role="status">
        <BrandLoading size={40} text={LobeHubText} />
      </div>
      {showDebug && (
        <div {...stylex.props(stylesAtomic['debug'])}>
          <div className={fallback.debugRow}>
            <code>Debug ID:</code>
            <span className={fallback.debugTag}>
              <code>{debugId}</code>
            </span>
          </div>
          <div {...stylex.props(stylesAtomic['debugHint'])}>only visible in development</div>
        </div>
      )}
    </div>
  );
};

export { BrandTextLoading };
