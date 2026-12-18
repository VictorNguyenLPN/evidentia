import type { LegalDocumentBody, LegalSection } from '@lobechat/types';
import { z } from 'zod';

const sectionReferencesSchema = z.record(
  z.string(),
  z.object({
    provisionIds: z.array(z.string()),
    versionRefs: z.array(
      z.looseObject({ eventKey: z.string(), sourceJsonPath: z.string().optional() }),
    ),
  }),
);
const paragraphProvenanceSchema = z.record(
  z.string(),
  z.array(
    z.looseObject({
      chunk_id: z.string().optional(),
      hierarchy_path: z.array(z.string()).min(1).optional(),
      node_type: z.enum(['article', 'clause', 'document', 'point']),
      provision_id: z.string().optional(),
    }),
  ),
);

const getNodeType = (heading: string | undefined) => {
  const label = heading?.trim().split(/\s/u, 1)[0]?.toLowerCase();
  switch (label) {
    case 'điều': {
      return 'article';
    }
    case 'khoản': {
      return 'clause';
    }
    case 'điểm': {
      return 'point';
    }
    default: {
      return heading ? 'section' : 'document';
    }
  }
};

export const buildPublicLawChunks = (document: {
  body: LegalDocumentBody;
  paragraphProvenance?: unknown;
  sectionReferences: unknown;
  title: string;
}) => {
  const { data: references } = sectionReferencesSchema.safeParse(document.sectionReferences);
  const { data: provenance } = paragraphProvenanceSchema.safeParse(document.paragraphProvenance);
  const chunks: Array<{
    index: number;
    metadata: Record<string, unknown>;
    text: string;
  }> = [];

  const add = (paragraphs: string[], hierarchyPath: string[], sectionPath: number[]) => {
    const key = JSON.stringify(sectionPath);
    const reference = references?.[key];
    const units = provenance?.[key];
    const hasSourceBoundaries = units?.length === paragraphs.length;
    const texts = hasSourceBoundaries
      ? paragraphs
      : [paragraphs.filter((part) => part.trim()).join('\n\n')];
    for (const [offset, text] of texts.entries()) {
      if (!text.trim()) continue;
      const index = chunks.length;
      const unit = hasSourceBoundaries ? units[offset] : undefined;
      const provisionIds = unit
        ? unit.provision_id
          ? [unit.provision_id]
          : []
        : reference?.provisionIds;
      const versionRefs =
        unit && texts.length > 1
          ? reference?.versionRefs.filter(({ sourceJsonPath }) =>
              sourceJsonPath?.includes(`.chunks[${index}].versions[`),
            )
          : reference?.versionRefs;
      chunks.push({
        index,
        metadata: {
          legal: {
            hierarchyPath: unit?.hierarchy_path ?? hierarchyPath,
            nodeType:
              unit?.node_type ?? getNodeType(sectionPath.length ? hierarchyPath.at(-1) : undefined),
            ...(provisionIds?.length === 1 && { provisionId: provisionIds[0] }),
            ...(provisionIds && { provisionIds }),
            ...(unit?.chunk_id && { sourceChunkId: unit.chunk_id, sourceMetadata: unit }),
            ...(versionRefs && { versionRefs }),
          },
        },
        text,
      });
    }
  };
  const visit = (sections: LegalSection[], hierarchyPath: string[], sectionPath: number[]) => {
    sections.forEach((section, index) => {
      const childHierarchy = [...hierarchyPath, section.heading];
      const childPath = [...sectionPath, index];
      add(section.paragraphs, childHierarchy, childPath);
      visit(section.children, childHierarchy, childPath);
    });
  };

  add(document.body.preamble, [document.title], []);
  visit(document.body.sections, [document.title], []);
  return chunks;
};
