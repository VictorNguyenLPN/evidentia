import { Drawer, Flexbox } from '@lobehub/ui';
import { cssVar } from '@lobehub/ui/stylex/cssVar.stylex';
import * as stylex from '@stylexjs/stylex';
import { memo } from 'react';

import { dynamic } from '@/libs/next/dynamic';
import { fileManagerSelectors, useFileStore } from '@/store/file';

import { Content } from './Content';

const FileViewer = dynamic(
  () => import('@/features/FileViewer').then((m) => ({ default: m.FileViewer })),
  { ssr: false },
);

const NARROW = '@container (max-width: 560px)';
const styles = stylex.create({
  container: { containerType: 'inline-size', height: '100%' },
  layout: {
    display: 'flex',
    flexDirection: { default: 'row', [NARROW]: 'column' },
    height: '100%',
  },
  preview: {
    flex: { default: '2 1 0', [NARROW]: '1 1 0' },
    minHeight: 0,
    minWidth: 0,
    overflow: 'auto',
  },
  chunks: { flexGrow: '1', flexShrink: '1', flexBasis: '0', minHeight: 0, minWidth: 0 },
  chunksDivider: {
    borderColor: cssVar.colorBorderSecondary,
    borderStyle: 'solid',
    borderWidth: 0,
    borderBlockStartWidth: { default: 0, [NARROW]: 1 },
    borderInlineStartWidth: { default: 1, [NARROW]: 0 },
  },
});

/**
 * Showing the chunk info of a file
 */
const ChunkDrawer = memo(() => {
  const [fileId, open, closeChunkDrawer] = useFileStore((s) => [
    s.chunkDetailId,
    !!s.chunkDetailId,
    s.closeChunkDrawer,
  ]);
  const file = useFileStore(fileManagerSelectors.getFileByChunkTargetId(fileId));

  return (
    <Drawer
      open={open}
      title={file?.name}
      width={'min(100%, 736px)'}
      styles={{
        bodyContent: { height: '100%', padding: 0 },
      }}
      onClose={() => {
        closeChunkDrawer();
      }}
    >
      <div {...stylex.props(styles.container)}>
        <div {...stylex.props(styles.layout)}>
          {file && (
            <div {...stylex.props(styles.preview)}>
              <FileViewer {...file} id={file.fileId ?? file.id} />
            </div>
          )}
          <Flexbox {...stylex.props(styles.chunks, !!file && styles.chunksDivider)}>
            <Content />
          </Flexbox>
        </div>
      </div>
    </Drawer>
  );
});

export { ChunkDrawer };
