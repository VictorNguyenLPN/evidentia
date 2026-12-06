import { isLegalToolAllowed } from '@/const/legalPolicy';

import {
  dropToolFromSet,
  generateOwnedToolNames,
  stripApisFromTool,
} from '../../shareGate/toolSetMutation';
import type { ShareGateToolSet } from '../../shareGate/types';

/** Restrict both discovery manifests and the schemas actually offered to the model. */
export const applyLegalToolPolicy = (toolSet: ShareGateToolSet): void => {
  for (const [identifier, manifest] of Object.entries(toolSet.manifestMap)) {
    const blocked = new Set(
      manifest.api
        .filter((api) => !isLegalToolAllowed(identifier, api.name, manifest.type))
        .map((api) => api.name),
    );
    if (blocked.size === manifest.api.length) dropToolFromSet(toolSet, identifier);
    else stripApisFromTool(toolSet, identifier, blocked);
  }
  const allowedNames = new Set(
    Object.entries(toolSet.manifestMap).flatMap(([id, manifest]) => [
      ...generateOwnedToolNames(id, manifest),
    ]),
  );
  toolSet.tools = toolSet.tools?.filter((tool) => allowedNames.has(tool.function?.name));
};
