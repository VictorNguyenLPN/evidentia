import { describe, expect, it } from 'vitest';

import { buildToolSet, toolName } from '../../shareGate/testUtils';
import { applyLegalToolPolicy } from './legalPolicy';

describe('legal research tool discovery', () => {
  it('removes writes, external tools and orphan schemas from every discovery map', () => {
    const set = buildToolSet([
      {
        identifier: 'lobe-knowledge-base',
        apis: ['readKnowledge', 'searchKnowledgeBase', 'createDocument'].map((name) => ({ name })),
      },
      { identifier: 'lobe-local-system', apis: [{ name: 'runCommand' }] },
      { identifier: 'external-mcp', apis: [{ name: 'readKnowledge' }], type: 'mcp' },
    ]);
    set.tools!.push({ type: 'function', function: { name: 'orphan-function' } });
    applyLegalToolPolicy(set);
    expect(Object.keys(set.manifestMap)).toEqual(['lobe-knowledge-base']);
    expect(set.manifestMap['lobe-knowledge-base'].api.map((api) => api.name)).toEqual([
      'readKnowledge',
      'searchKnowledgeBase',
    ]);
    expect(set.enabledToolIds).toEqual(['lobe-knowledge-base']);
    expect(set.tools!.map((tool) => tool.function.name)).toEqual([
      toolName('lobe-knowledge-base', 'readKnowledge'),
      toolName('lobe-knowledge-base', 'searchKnowledgeBase'),
    ]);
    expect(set.executorMap['lobe-local-system']).toBeUndefined();
    expect(set.sourceMap['external-mcp']).toBeUndefined();
  });
});
