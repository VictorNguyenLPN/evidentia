'use client';

import { GenerationLayout } from '@/features/Generation/GenerationLayout';
import { useVideoStore } from '@/store/video';

import Sidebar from './Sidebar';

const VideoLayout = () => <GenerationLayout sidebar={<Sidebar />} useStore={useVideoStore} />;

export default VideoLayout;
