import { BookOpen, Briefcase, Folder, Landmark, Scale, Star } from 'lucide-react';

export const PROJECT_ICONS = [
  { id: 'folder', icon: Folder },
  { id: 'briefcase', icon: Briefcase },
  { id: 'scale', icon: Scale },
  { id: 'book', icon: BookOpen },
  { id: 'landmark', icon: Landmark },
  { id: 'star', icon: Star },
] as const;

const SVG_AVATAR_PREFIX = 'data:image/svg+xml,';

export const projectIconAvatar = (svg: SVGSVGElement) =>
  `${SVG_AVATAR_PREFIX}${encodeURIComponent(svg.outerHTML)}`;

/** Read our saved icon selection; uploaded images and emoji stay ordinary avatars. */
export const readProjectIconAppearance = (avatar?: string | null) => {
  if (!avatar?.startsWith(SVG_AVATAR_PREFIX)) return undefined;
  try {
    const svg = new DOMParser().parseFromString(
      decodeURIComponent(avatar.slice(SVG_AVATAR_PREFIX.length)),
      'image/svg+xml',
    ).documentElement;
    if (svg.localName !== 'svg') return undefined;
    const option = PROJECT_ICONS.find((item) => item.id === svg.getAttribute('data-project-icon'));
    const color = svg.getAttribute('stroke');
    if (!option || !color || !/^#[\da-f]{6}$/i.test(color)) return undefined;
    return { color, id: option.id };
  } catch {
    return undefined;
  }
};
