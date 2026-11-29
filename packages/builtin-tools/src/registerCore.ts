import {
  LobeActivatorInspectors,
  LobeActivatorManifest,
  LobeActivatorRenders,
} from '@lobechat/builtin-tool-activator/client';
import {
  AgentBuilderInspectors,
  AgentBuilderInterventions,
  AgentBuilderManifest,
  AgentBuilderRenders,
  AgentBuilderStreamings,
} from '@lobechat/builtin-tool-agent-builder/client';
import {
  AgentDocumentsInspectors,
  AgentDocumentsInterventions,
  AgentDocumentsManifest,
  AgentDocumentsRenders,
  AgentDocumentsStreamings,
} from '@lobechat/builtin-tool-agent-documents/client';
import {
  AgentManagementInspectors,
  AgentManagementManifest,
  AgentManagementRenders,
  AgentManagementStreamings,
} from '@lobechat/builtin-tool-agent-management/client';
import { CredsIdentifier, CredsInterventions } from '@lobechat/builtin-tool-creds/client';
import {
  GroupAgentBuilderInspectors,
  GroupAgentBuilderManifest,
  GroupAgentBuilderRenders,
  GroupAgentBuilderStreamings,
} from '@lobechat/builtin-tool-group-agent-builder/client';
import {
  GroupManagementInspectors,
  GroupManagementInterventions,
  GroupManagementManifest,
  GroupManagementRenders,
  GroupManagementStreamings,
} from '@lobechat/builtin-tool-group-management/client';
import {
  KnowledgeBaseInspectors,
  KnowledgeBaseManifest,
  KnowledgeBaseRenders,
} from '@lobechat/builtin-tool-knowledge-base/client';
import {
  LobeAgentInspectors,
  LobeAgentInterventions,
  LobeAgentManifest,
  LobeAgentRenders,
  LobeAgentStreamings,
} from '@lobechat/builtin-tool-lobe-agent/client';
import {
  McpEventsIdentifier,
  McpEventsInspectors,
  McpEventsInterventions,
  McpEventsRenders,
} from '@lobechat/builtin-tool-mcp-events/client';
import {
  MemoryInspectors,
  MemoryInterventions,
  MemoryManifest,
  MemoryRenders,
  MemoryStreamings,
} from '@lobechat/builtin-tool-memory/client';
import {
  PageAgentInspectors,
  PageAgentManifest,
  PageAgentRenders,
  PageAgentStreamings,
} from '@lobechat/builtin-tool-page-agent/client';
import {
  SkillStoreInspectors,
  SkillStoreManifest,
  SkillStoreRenders,
} from '@lobechat/builtin-tool-skill-store/client';
import {
  SkillsInspectors,
  SkillsManifest,
  SkillsRenders,
} from '@lobechat/builtin-tool-skills/client';
import {
  TaskInspectors,
  TaskInterventions,
  TaskManifest,
  TaskRenders,
} from '@lobechat/builtin-tool-task/client';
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
 * Registers only the core Legal AI / RAG, agent orchestration, and undecided builtin tool UI surfaces.
 */
export const registerCoreBuiltinToolSurfaces = (): void => {
  if (coreBuiltinToolSurfacesRegistered) return;

  registerBuiltinRenders({
    [AgentBuilderManifest.identifier]: AgentBuilderRenders as Record<string, BuiltinRender>,
    [AgentDocumentsManifest.identifier]: AgentDocumentsRenders as Record<string, BuiltinRender>,
    [AgentManagementManifest.identifier]: AgentManagementRenders as Record<string, BuiltinRender>,
    [GroupAgentBuilderManifest.identifier]: GroupAgentBuilderRenders as Record<
      string,
      BuiltinRender
    >,
    [GroupManagementManifest.identifier]: GroupManagementRenders as Record<string, BuiltinRender>,
    [KnowledgeBaseManifest.identifier]: KnowledgeBaseRenders as Record<string, BuiltinRender>,
    [LobeAgentManifest.identifier]: LobeAgentRenders as Record<string, BuiltinRender>,
    [McpEventsIdentifier]: McpEventsRenders,
    [MemoryManifest.identifier]: MemoryRenders as Record<string, BuiltinRender>,
    [NotebookIdentifier]: NotebookRenders,
    [PageAgentManifest.identifier]: PageAgentRenders as Record<string, BuiltinRender>,
    [SkillStoreManifest.identifier]: SkillStoreRenders as Record<string, BuiltinRender>,
    [SkillsManifest.identifier]: SkillsRenders as Record<string, BuiltinRender>,
    [TaskManifest.identifier]: TaskRenders as Record<string, BuiltinRender>,
    [UserInteractionIdentifier]: UserInteractionRenders as Record<string, BuiltinRender>,
    [LobeActivatorManifest.identifier]: LobeActivatorRenders as Record<string, BuiltinRender>,
    [WebBrowsingManifest.identifier]: WebBrowsingRenders as Record<string, BuiltinRender>,
  });

  registerBuiltinInspectors({
    [AgentBuilderManifest.identifier]: AgentBuilderInspectors as Record<string, BuiltinInspector>,
    [AgentDocumentsManifest.identifier]: AgentDocumentsInspectors as Record<
      string,
      BuiltinInspector
    >,
    [AgentManagementManifest.identifier]: AgentManagementInspectors as Record<
      string,
      BuiltinInspector
    >,
    [GroupAgentBuilderManifest.identifier]: GroupAgentBuilderInspectors as Record<
      string,
      BuiltinInspector
    >,
    [GroupManagementManifest.identifier]: GroupManagementInspectors as Record<
      string,
      BuiltinInspector
    >,
    [KnowledgeBaseManifest.identifier]: KnowledgeBaseInspectors as Record<string, BuiltinInspector>,
    [LobeAgentManifest.identifier]: LobeAgentInspectors as Record<string, BuiltinInspector>,
    [McpEventsIdentifier]: McpEventsInspectors,
    [MemoryManifest.identifier]: MemoryInspectors as Record<string, BuiltinInspector>,
    [PageAgentManifest.identifier]: PageAgentInspectors as Record<string, BuiltinInspector>,
    [LobeActivatorManifest.identifier]: LobeActivatorInspectors as Record<string, BuiltinInspector>,
    [SkillStoreManifest.identifier]: SkillStoreInspectors as Record<string, BuiltinInspector>,
    [SkillsManifest.identifier]: SkillsInspectors as Record<string, BuiltinInspector>,
    [TaskManifest.identifier]: TaskInspectors as Record<string, BuiltinInspector>,
    [UserInteractionIdentifier]: UserInteractionInspectors as Record<string, BuiltinInspector>,
    [WebBrowsingManifest.identifier]: WebBrowsingInspectors as Record<string, BuiltinInspector>,
  });

  registerBuiltinStreamings({
    [AgentBuilderManifest.identifier]: AgentBuilderStreamings as Record<string, BuiltinStreaming>,
    [AgentDocumentsManifest.identifier]: AgentDocumentsStreamings as Record<
      string,
      BuiltinStreaming
    >,
    [AgentManagementManifest.identifier]: AgentManagementStreamings as Record<
      string,
      BuiltinStreaming
    >,
    [GroupAgentBuilderManifest.identifier]: GroupAgentBuilderStreamings as Record<
      string,
      BuiltinStreaming
    >,
    [GroupManagementManifest.identifier]: GroupManagementStreamings as Record<
      string,
      BuiltinStreaming
    >,
    [LobeAgentManifest.identifier]: LobeAgentStreamings as Record<string, BuiltinStreaming>,
    [MemoryManifest.identifier]: MemoryStreamings as Record<string, BuiltinStreaming>,
    [PageAgentManifest.identifier]: PageAgentStreamings as Record<string, BuiltinStreaming>,
  });

  registerBuiltinInterventions({
    [AgentBuilderManifest.identifier]: AgentBuilderInterventions as Record<
      string,
      BuiltinIntervention
    >,
    [AgentDocumentsManifest.identifier]: AgentDocumentsInterventions as Record<
      string,
      BuiltinIntervention
    >,
    [CredsIdentifier]: CredsInterventions as Record<string, BuiltinIntervention>,
    [GroupManagementManifest.identifier]: GroupManagementInterventions as Record<
      string,
      BuiltinIntervention
    >,
    [LobeAgentManifest.identifier]: LobeAgentInterventions as Record<string, BuiltinIntervention>,
    [McpEventsIdentifier]: McpEventsInterventions,
    [MemoryManifest.identifier]: MemoryInterventions as Record<string, BuiltinIntervention>,
    [TaskManifest.identifier]: TaskInterventions as Record<string, BuiltinIntervention>,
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
