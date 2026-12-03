import { dynamic } from '@/libs/next/dynamic';

export const LazySharePopover = dynamic(() =>
  import('.').then((m) => ({ default: m.SharePopover })),
);
