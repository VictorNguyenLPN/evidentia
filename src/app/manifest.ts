import { BRANDING_DESCRIPTION, BRANDING_NAME } from '@lobechat/business-const';
import type { MetadataRoute } from 'next';

const manifest = (): MetadataRoute.Manifest => ({
  background_color: '#000000',
  categories: ['education', 'productivity'],
  description: BRANDING_DESCRIPTION,
  display: 'standalone',
  icons: [
    { purpose: 'any', sizes: 'any', src: '/logo.svg', type: 'image/svg+xml' },
    { purpose: 'any', sizes: '192x192', src: '/app-icons/icon-192x192.png', type: 'image/png' },
    { purpose: 'any', sizes: '512x512', src: '/app-icons/icon-512x512.png', type: 'image/png' },
  ],
  id: 'evidentia',
  name: BRANDING_NAME,
  scope: '/',
  short_name: BRANDING_NAME,
  start_url: '/',
  theme_color: '#000000',
});

export default manifest;
