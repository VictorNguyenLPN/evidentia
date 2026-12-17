import { readFile } from 'node:fs/promises';

import type { Plugin } from 'vite';

const marker = '<!--SPA_BOOT_FEEDBACK-->';
const brandedMarker = '<!--SPA_LOADING_SCREEN-->';

const styles = `
  [data-spa-boot-feedback] {
    position: fixed;
    inset: 0;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 12px;
    background: Canvas;
    color: CanvasText;
    color-scheme: light dark;
    font: 14px system-ui, sans-serif;
  }
  [data-spa-boot-feedback] p { margin: 0; }
  [data-spa-boot-retry] {
    visibility: hidden;
    animation: spa-boot-show-retry 0s 8s forwards;
  }
  @keyframes spa-boot-show-retry { to { visibility: visible; } }
`;

const placeholder = `
  <div data-spa-boot-feedback>
    <p role="status">Loading…</p>
    <button data-spa-boot-retry type="button" onclick="location.reload()">Reload</button>
  </div>
`;

const readSection = (html: string, section: 'HEAD' | 'SCREEN') => {
  const content = html.split(`<!--SPA_LOADING_${section}_START-->`)[1];
  const end = `<!--SPA_LOADING_${section}_END-->`;
  if (!content?.includes(end)) throw new Error(`Missing Web SPA loading section: ${section}`);
  return content.split(end)[0];
};

export const spaBootFeedback = (webEntry: string): Plugin => ({
  name: 'spa-boot-feedback',
  transformIndexHtml: {
    async handler(html) {
      if (html.includes(brandedMarker)) {
        const webHtml = await readFile(webEntry, 'utf8');
        const head = readSection(webHtml, 'HEAD');
        const screen = readSection(webHtml, 'SCREEN');
        html = html
          .replace('<!--SPA_LOADING_HEAD-->', () => head)
          .replace(brandedMarker, () => screen);
      } else if (html.includes(marker)) {
        html = html.replace(marker, placeholder);
      } else {
        return;
      }

      return {
        html,
        tags: [{ children: styles, injectTo: 'head', tag: 'style' }],
      };
    },
    order: 'pre',
  },
});
