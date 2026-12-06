import type { AnchorItem } from '@lobehub/ui';

import type { LegalSection } from '@/types/legalDocument';

export const legalSectionId = (path: number[]) => `legal-section-${path.join('-')}`;

export const legalToc = (sections: LegalSection[], parent: number[] = []): AnchorItem[] =>
  sections.flatMap((section, index) => {
    const path = [...parent, index];
    const children = legalToc(section.children, path);
    if (/^(Khoản|Điểm)\s/u.test(section.heading)) return children;
    const id = legalSectionId(path);
    return [{ children, href: `#${id}`, key: id, title: section.heading }];
  });
