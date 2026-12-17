import type { LegalSection } from '@/types/legalDocument';
import { normalizeSearchText } from '@/utils/normalizeSearchText';

export interface LegalTocItem {
  children: LegalTocItem[];
  href: string;
  key: string;
  title: string;
}

export const legalSectionId = (path: number[]) => `legal-section-${path.join('-')}`;
export const LEGAL_PREAMBLE_ID = 'legal-preamble';

export const legalToc = (sections: LegalSection[], parent: number[] = []): LegalTocItem[] =>
  sections.flatMap((section, index) => {
    const path = [...parent, index];
    const children = legalToc(section.children, path);
    if (/^(Khoản|Điểm)\s/u.test(section.heading)) return children;
    const id = legalSectionId(path);
    return [{ children, href: `#${id}`, key: id, title: section.heading }];
  });

export const filterLegalToc = (items: LegalTocItem[], search: string): LegalTocItem[] => {
  const keyword = normalizeSearchText(search);
  if (!keyword) return items;
  const filter = (list: LegalTocItem[]): LegalTocItem[] =>
    list.flatMap((item) => {
      if (normalizeSearchText(item.title).includes(keyword)) return [item];
      const children = filter(item.children);
      return children.length ? [{ ...item, children }] : [];
    });
  return filter(items);
};
