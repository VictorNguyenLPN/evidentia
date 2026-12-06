import {
  LobeActivatorInspectors,
  LobeActivatorManifest,
  LobeActivatorRenders,
} from '@lobechat/builtin-tool-activator/client';
import {
  AgentDocumentsInspectors,
  AgentDocumentsInterventions,
  AgentDocumentsManifest,
  AgentDocumentsRenders,
  AgentDocumentsStreamings,
} from '@lobechat/builtin-tool-agent-documents/client';
import {
  KnowledgeBaseInspectors,
  KnowledgeBaseManifest,
  KnowledgeBaseRenders,
} from '@lobechat/builtin-tool-knowledge-base/client';
import {
  McpEventsIdentifier,
  McpEventsInspectors,
  McpEventsInterventions,
  McpEventsRenders,
} from '@lobechat/builtin-tool-mcp-events/client';
import {
  PageAgentInspectors,
  PageAgentManifest,
  PageAgentRenders,
  PageAgentStreamings,
} from '@lobechat/builtin-tool-page-agent/client';
import {
  UserInteractionIdentifier,
  UserInteractionInspectors,
  UserInteractionInterventions,
  UserInteractionRenders,
} from '@lobechat/builtin-tool-user-interaction/client';
import {
  WebBrowsingInspectors,
  WebBrowsingManifest,
  WebBrowsingPlaceholders,
  WebBrowsingPortal,
  WebBrowsingPortalTitle,
  WebBrowsingRenders,
} from '@lobechat/builtin-tool-web-browsing/client';
import type {
  BuiltinInspector,
  BuiltinIntervention,
  BuiltinPlaceholder,
  BuiltinPortal,
  BuiltinPortalTitle,
  BuiltinRender,
  BuiltinStreaming,
} from '@lobechat/types';

import { registerBuiltinInspectors } from './inspectors';
import { registerBuiltinInterventions } from './interventions';
import { NotebookIdentifier, NotebookRenders } from './notebook';
import { registerBuiltinPlaceholders } from './placeholders';
import { registerBuiltinPortals } from './portals';
import { registerBuiltinRenders } from './renders';
import { registerBuiltinStreamings } from './streamings';

let coreBuiltinToolSurfacesRegistered = false;

/**
 * Registers document, retrieval, browsing and user-interaction surfaces for the legal demo.
 */
export const registerCoreBuiltinToolSurfaces = (): void => {
  if (coreBuiltinToolSurfacesRegistered) return;

  registerBuiltinRenders({
    [AgentDocumentsManifest.identifier]: AgentDocumentsRenders as Record<string, BuiltinRender>,
    [KnowledgeBaseManifest.identifier]: KnowledgeBaseRenders as Record<string, BuiltinRender>,
    [McpEventsIdentifier]: McpEventsRenders,
    [NotebookIdentifier]: NotebookRenders,
    [PageAgentManifest.identifier]: PageAgentRenders as Record<string, BuiltinRender>,
    [UserInteractionIdentifier]: UserInteractionRenders as Record<string, BuiltinRender>,
    [LobeActivatorManifest.identifier]: LobeActivatorRenders as Record<string, BuiltinRender>,
    [WebBrowsingManifest.identifier]: WebBrowsingRenders as Record<string, BuiltinRender>,
  });

  registerBuiltinInspectors({
    [AgentDocumentsManifest.identifier]: AgentDocumentsInspectors as Record<
      string,
      BuiltinInspector
    >,
    [KnowledgeBaseManifest.identifier]: KnowledgeBaseInspectors as Record<string, BuiltinInspector>,
    [McpEventsIdentifier]: McpEventsInspectors,
    [PageAgentManifest.identifier]: PageAgentInspectors as Record<string, BuiltinInspector>,
    [LobeActivatorManifest.identifier]: LobeActivatorInspectors as Record<string, BuiltinInspector>,
    [UserInteractionIdentifier]: UserInteractionInspectors as Record<string, BuiltinInspector>,
    [WebBrowsingManifest.identifier]: WebBrowsingInspectors as Record<string, BuiltinInspector>,
  });

  registerBuiltinStreamings({
    [AgentDocumentsManifest.identifier]: AgentDocumentsStreamings as Record<
      string,
      BuiltinStreaming
    >,
    [PageAgentManifest.identifier]: PageAgentStreamings as Record<string, BuiltinStreaming>,
  });

  registerBuiltinInterventions({
    [AgentDocumentsManifest.identifier]: AgentDocumentsInterventions as Record<
      string,
      BuiltinIntervention
    >,
    [McpEventsIdentifier]: McpEventsInterventions,
    [UserInteractionIdentifier]: UserInteractionInterventions as Record<
      string,
      BuiltinIntervention
    >,
  });

  registerBuiltinPlaceholders({
    [WebBrowsingManifest.identifier]: WebBrowsingPlaceholders as Record<string, BuiltinPlaceholder>,
  });

  registerBuiltinPortals({
    portals: {
      [WebBrowsingManifest.identifier]: WebBrowsingPortal as BuiltinPortal,
    },
    titles: {
      [WebBrowsingManifest.identifier]: WebBrowsingPortalTitle as BuiltinPortalTitle,
    },
  });

  coreBuiltinToolSurfacesRegistered = true;
};
