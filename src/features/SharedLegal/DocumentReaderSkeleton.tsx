import { Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';

import { ArticleSkeleton } from '@/components/Skeleton/Article';
import { SkeletonBar } from '@/components/Skeleton/Bar';
import { NavHeader } from '@/features/NavHeader';
import { useIsMobileWeb } from '@/hooks/useIsMobileWeb';

import { documentReaderStyles as styles } from './documentReaderStyles';

export const DocumentReaderSkeleton = ({ header = true }: { header?: boolean }) => {
  const mobile = useIsMobileWeb();
  return (
    <Flexbox aria-busy flex={1} style={{ minHeight: 0 }}>
      {header && (
        <NavHeader
          left={<SkeletonBar height={16} width={94} />}
          right={mobile ? <SkeletonBar height={28} width={88} /> : undefined}
          style={{ borderBlockEnd: `1px solid ${cssVar.colorBorderSecondary}` }}
        />
      )}
      <div {...stylex.props(styles.container)}>
        <div {...stylex.props(styles.layout, !mobile && styles.withToc)}>
          {!mobile && (
            <aside {...stylex.props(styles.toc)}>
              <Flexbox gap={16} padding={16}>
                <SkeletonBar height={18} width={'52%'} />
                {[82, 70, 87, 64, 76].map((width) => (
                  <SkeletonBar height={14} key={width} width={`${width}%`} />
                ))}
              </Flexbox>
            </aside>
          )}
          <div {...stylex.props(styles.scroll)}>
            <div {...stylex.props(styles.content)}>
              <Flexbox align={'center'} {...stylex.props(styles.title)}>
                <SkeletonBar height={30} width={'62%'} />
              </Flexbox>
              <div {...stylex.props(styles.metadata)}>
                {['identity', 'issueDate', 'effectDate', 'status', 'source'].map((key) => (
                  <Flexbox
                    gap={6}
                    key={key}
                    {...stylex.props(
                      styles.metadataItem,
                      key === 'identity' && styles.metadataIdentity,
                      key === 'status' && styles.metadataStatus,
                    )}
                  >
                    <SkeletonBar height={12} width={'40%'} />
                    <SkeletonBar height={16} width={'64%'} />
                  </Flexbox>
                ))}
              </div>
              <ArticleSkeleton rows={8} title={false} />
            </div>
          </div>
        </div>
      </div>
    </Flexbox>
  );
};
