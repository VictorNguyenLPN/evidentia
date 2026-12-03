'use client';

import { GenerationLayout } from '@/features/Generation/GenerationLayout';
import { useMusicStore } from '@/store/music';

import Sidebar from './Sidebar';

const MusicLayout = () => <GenerationLayout sidebar={<Sidebar />} useStore={useMusicStore} />;

export default MusicLayout;
