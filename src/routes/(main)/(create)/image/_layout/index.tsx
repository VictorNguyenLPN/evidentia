'use client';

import { GenerationLayout } from '@/features/Generation/GenerationLayout';
import { useImageStore } from '@/store/image';

import RegisterHotkeys from './RegisterHotkeys';
import Sidebar from './Sidebar';

const ImageLayout = () => (
  <GenerationLayout extra={<RegisterHotkeys />} sidebar={<Sidebar />} useStore={useImageStore} />
);

export default ImageLayout;
