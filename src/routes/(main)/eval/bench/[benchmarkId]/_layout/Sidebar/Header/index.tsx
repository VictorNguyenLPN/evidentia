'use client';

import { memo } from 'react';

import { benchmarkSidebarBackPath } from '@/features/LobeBench/experimentNavigation';
import { useIsLobeBenchBenchmark } from '@/features/LobeBench/useIsLobeBenchBenchmark';
import { SideBarHeaderLayout } from '@/features/NavPanel/SideBarHeaderLayout';

import { useActiveBenchmarkId } from '../useActiveBenchmarkId';
import BenchmarkHead from './BenchmarkHead';

const Header = memo(() => {
  const benchmarkId = useActiveBenchmarkId();
  const lobeBench = useIsLobeBenchBenchmark(benchmarkId);
  return (
    <SideBarHeaderLayout
      backTo={benchmarkSidebarBackPath(benchmarkId, lobeBench)}
      left={<BenchmarkHead id={benchmarkId} />}
    />
  );
});

export default Header;
