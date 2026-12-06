/**
 * Characterization tests for the branches of `discoverTools` that the
 * existing scenario suites (installed plugins, discoverable connectors, share
 * gate, feature gate, parallel reads) do not reach: the disabled-tools short
 * circuit, client function tools, connector permission patching, the
 * ownership note, turn-scoped builtins, device routing and the fixed-device
 * failure, group-supervisor authorization, and the credential snapshot.
 */
import { LobeAgentManifest } from '@lobechat/builtin-tool-lobe-agent';
import { MessageToolIdentifier } from '@lobechat/builtin-tool-message';
import { RemoteDeviceManifest } from '@lobechat/builtin-tool-remote-device';
import { TaskIdentifier } from '@lobechat/builtin-tool-task';
import { TRPCError } from '@trpc/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as ServerFeatureFlags from '@/server/featureFlags';
import type * as MechaModule from '@/server/modules/Mecha';
import { createServerAgentToolsEngine } from '@/server/modules/Mecha';
import { getScopedOnlineDevices } from '@/server/services/deviceGateway/scopedDevices';
import {
  buildConnectorOwnershipPrompt,
  collectBorrowedConnectors,
} from '@/server/utils/connectorAttribution';

import { toolSetsFrom } from '../../__tests__/testUtils/connectorToolSets';
import { discoverTools } from '.';

vi.mock('@/server/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof ServerFeatureFlags>()),
  getServerFeatureFlagsStateFromRuntimeConfig: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/business/client/model-bank/loadModels', () => ({
  loadModels: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/server/services/agentSignal/featureGate', () => ({
  isAgentSignalEnabledForUser: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/database/models/aiModel', () => ({
  AiModelModel: class {
    findByIdAndProvider = vi.fn().mockResolvedValue(undefined);
  },
}));
vi.mock('@/database/models/aiProvider', () => ({
  AiProviderModel: class {
    findById = vi.fn().mockResolvedValue(undefined);
  },
}));
const { chatGroupState } = vi.hoisted(() => ({
  chatGroupState: {
    roster: [] as Array<{ agentId: string; role: string | null; title: string | null }>,
  },
}));
vi.mock('@/database/models/chatGroup', () => ({
  ChatGroupModel: class {
    findById = vi.fn(async () => ({ content: 'group prompt', title: 'Group' }));
    getGroupAgentsWithMeta = vi.fn(async () => chatGroupState.roster);
  },
}));
const { projectState } = vi.hoisted(() => ({
  projectState: {
    coordinatorAgentId: 'coordinator-1' as string | null,
    inboxAgentId: 'lobe-ai',
    knowledgeBaseIds: [] as string[],
  },
}));
vi.mock('@/database/models/project', () => ({
  ProjectModel: class {
    findById = vi.fn(async (id: string) => ({
      coordinatorAgentId: projectState.coordinatorAgentId,
      id,
    }));
    getEnabledKnowledgeBaseIds = vi.fn(async () => projectState.knowledgeBaseIds);
    // A cleared main agent reads back as LobeAI.
    resolveCoordinatorAgents = vi.fn(async (items: Array<{ coordinatorAgentId: string | null }>) =>
      items.map((item) => ({
        ...item,
        coordinatorAgentId: item.coordinatorAgentId ?? projectState.inboxAgentId,
      })),
    );
  },
}));
const { connectorToolState } = vi.hoisted(() => ({
  connectorToolState: { tools: [] as Array<{ permission: string; toolName: string }> },
}));
// Permission patching builds its own model rather than using `deps`.
vi.mock('@/database/models/connectorTool', () => ({
  ConnectorToolModel: class {
    static forEvaluation() {
      return new this();
    }
    queryByConnector = vi.fn(async () => connectorToolState.tools);
  },
}));
vi.mock('@/server/services/connector/refresh', () => ({
  buildLastSyncedAtMap: vi.fn().mockReturnValue(new Map()),
  scheduleStaleConnectorToolsRefresh: vi.fn(),
}));
const { deviceGatewayState } = vi.hoisted(() => ({ deviceGatewayState: { isConfigured: false } }));
vi.mock('@/server/services/deviceGateway', () => ({
  deviceGateway: {
    get isConfigured() {
      return deviceGatewayState.isConfigured;
    },
  },
}));
vi.mock('@/server/services/deviceGateway/scopedDevices', () => ({
  getScopedOnlineDevices: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/server/utils/connectorAttribution', () => ({
  buildConnectorOwnershipPrompt: vi.fn().mockReturnValue(''),
  collectBorrowedConnectors: vi.fn().mockReturnValue([]),
  resolveUserDisplayMap: vi.fn().mockResolvedValue(new Map()),
}));
vi.mock('@/server/services/aiAgent/utils/mediaAvailability', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  isMultimodalUnderstandingConfigured: vi.fn(() => true),
}));
vi.mock('@/server/modules/Mecha', async (importOriginal) => {
  const actual = await importOriginal<typeof MechaModule>();
  return {
    ...actual,
    createServerAgentToolsEngine: vi.fn(actual.createServerAgentToolsEngine),
  };
});

const skillManifest = (identifier: string) => ({
  api: [
    {
      description: `${identifier} api`,
      name: 'doThing',
      parameters: { properties: {}, type: 'object' },
    },
  ],
  identifier,
  meta: { title: identifier },
  type: 'builtin',
});

interface RunOptions {
  agentConfig?: Record<string, unknown>;
  appContext?: Record<string, unknown>;
  /** The `auto` entries of the agent's plugins — what turns a connector on. */
  autoSkillIds?: string[];
  canUseDevice?: boolean;
  composioManifests?: unknown[];
  connectorResolve?: (ids: string[]) => unknown[];
  connectorTools?: Array<{ permission: string; toolName: string }>;
  credsList?: () => Promise<unknown>;
  input?: Record<string, unknown>;
  installedPlugins?: unknown[];
  lobehubSkillManifests?: unknown[];
  workspaceId?: string;
}

const run = (options: RunOptions = {}) => {
  connectorToolState.tools = options.connectorTools ?? [];
  const messageModel = { update: vi.fn() };
  const credsList = options.credsList ?? vi.fn().mockResolvedValue({ data: [] });
  const promise = discoverTools(
    {
      agentDocumentsService: { hasDocuments: vi.fn().mockResolvedValue(false) },
      composioService: {
        getComposioManifests: vi.fn().mockResolvedValue(options.composioManifests ?? []),
      },
      connectorModel: {
        resolveAll: vi.fn().mockResolvedValue([]),
        resolveByIdentifiers: vi.fn(async (ids: string[]) => options.connectorResolve?.(ids) ?? []),
        resolveToolSets: toolSetsFrom(
          async (ids: string[]) => options.connectorResolve?.(ids) ?? [],
        ),
      },
      connectorToolModel: {
        queryAllByConnectorIds: vi.fn().mockResolvedValue([]),
      },
      db: {} as never,
      getMarketService: vi.fn().mockResolvedValue({
        getLobehubSkillManifests: vi.fn().mockResolvedValue(options.lobehubSkillManifests ?? []),
        market: {
          creds: { list: credsList },
          organizations: { creds: () => ({ list: credsList }) },
        },
      }),
      messageModel,
      pluginModel: { query: vi.fn().mockResolvedValue(options.installedPlugins ?? []) },
      userId: 'user-1',
      workspaceId: options.workspaceId,
    } as never,
    {
      agentConfig: { chatConfig: {}, id: 'agent-1', plugins: [], ...options.agentConfig },
      appContext: options.appContext,
      assistantMessageId: 'assistant-1',
      autoSkillIds: options.autoSkillIds ?? [],
      canUseDevice: options.canUseDevice ?? false,
      model: 'test-model',
      prompt: 'hello',
      provider: 'test-provider',
      resolvedAgentId: 'agent-1',
      runFacts: {
        deviceSystemInfo: vi.fn().mockResolvedValue(undefined),
        userPreference: vi.fn().mockResolvedValue(undefined),
      },
      shareGate: undefined,
      topicId: undefined,
    } as never,
    {
      disabledPluginIds: [],
      globalMemoryEnabled: false,
      hasMentionedAgents: false,
      isFixedDeviceTarget: false,
      loadHistoryMessages: vi.fn().mockResolvedValue([]),
      throwIfExecutionAborted: vi.fn(),
      ...options.input,
    } as never,
  );
  return { messageModel, promise };
};

const lastEngineOptions = () =>
  vi.mocked(createServerAgentToolsEngine).mock.calls.at(-1)?.[1] as Record<string, any>;

beforeEach(() => {
  deviceGatewayState.isConfigured = false;
  chatGroupState.roster = [];
  projectState.coordinatorAgentId = 'coordinator-1';
  projectState.inboxAgentId = 'lobe-ai';
  projectState.knowledgeBaseIds = [];
  vi.mocked(getScopedOnlineDevices).mockReset().mockResolvedValue([]);
  vi.mocked(collectBorrowedConnectors).mockReset().mockReturnValue([]);
  vi.mocked(buildConnectorOwnershipPrompt).mockReset().mockReturnValue('');
  vi.mocked(createServerAgentToolsEngine).mockClear();
});

const functionTools = [
  { description: 'Look up the weather', name: 'getWeather', parameters: { type: 'object' } },
];

describe('discoverTools — disabled tools and client function tools', () => {});

describe('discoverTools — connector permissions and ownership', () => {
  it('patches skill, composio and community-MCP plugin manifests with connector permissions', async () => {
    const plugin = {
      customParams: {},
      identifier: 'community-mcp',
      manifest: skillManifest('community-mcp'),
    };
    const result = await run({
      autoSkillIds: ['lobehub-notion', 'composio-gmail', 'community-mcp'],
      composioManifests: [skillManifest('composio-gmail')],
      connectorResolve: (ids) =>
        ids.map((identifier, index) => ({ id: `conn-${index}`, identifier })),
      connectorTools: [{ permission: 'needs_approval', toolName: 'doThing' }],
      installedPlugins: [plugin],
      lobehubSkillManifests: [skillManifest('lobehub-notion')],
    }).promise;

    expect(result.lobehubSkillManifests[0].api[0]).toMatchObject({
      humanIntervention: 'required',
    });
    expect(result.composioManifests[0].api[0]).toMatchObject({ humanIntervention: 'required' });
    expect(lastEngineOptions().additionalManifests.map((m: any) => m.identifier)).toEqual([
      'lobehub-notion',
      'composio-gmail',
    ]);
    // The patched plugin is what the engine is built from.
    const engineContext = vi.mocked(createServerAgentToolsEngine).mock.calls.at(-1)?.[0] as any;
    expect(engineContext.installedPlugins[0].manifest.api[0]).toMatchObject({
      humanIntervention: 'required',
    });
  });

  it('returns the borrowed-connector ownership note as run context', async () => {
    vi.mocked(collectBorrowedConnectors).mockReturnValue([{ authorizerId: 'user-2' }] as never);
    vi.mocked(buildConnectorOwnershipPrompt).mockReturnValue('runs on user-2 account');

    const result = await run().promise;

    expect(result.connectorOwnershipNote).toBe('runs on user-2 account');
  });

  it('leaves the ownership note unset when nothing is borrowed', async () => {
    const result = await run().promise;

    expect(result.connectorOwnershipNote).toBeUndefined();
  });
});

describe('discoverTools — connector discovery', () => {
  const plugin = (identifier: string) => ({
    customParams: {},
    identifier,
    manifest: skillManifest(identifier),
  });
  const sources = {
    composioManifests: [skillManifest('composio-gmail')],
    installedPlugins: [plugin('community-mcp')],
    lobehubSkillManifests: [skillManifest('lobehub-notion')],
  };
  const engineManifestIds = () =>
    lastEngineOptions().additionalManifests.map((m: any) => m.identifier);
  const engineInstalledIds = () =>
    (vi.mocked(createServerAgentToolsEngine).mock.calls.at(-1)?.[0] as any).installedPlugins.map(
      (p: any) => p.identifier,
    );

  it('lets a connector that is on be discovered without invoking it up front', async () => {
    const result = await run({
      ...sources,
      autoSkillIds: ['lobehub-notion', 'composio-gmail', 'community-mcp'],
    }).promise;

    expect(engineManifestIds()).toEqual(['lobehub-notion', 'composio-gmail']);
    expect(engineInstalledIds()).toEqual(['community-mcp']);
    expect(result.agentPlugins).not.toContain('lobehub-notion');
    expect(result.agentPlugins).not.toContain('composio-gmail');
    expect(result.agentPlugins).not.toContain('community-mcp');
  });

  it('does not leak supervisor @-mentioned connectors from shared group history into an in-group member turn', async () => {
    const result = await run({
      ...sources,
      appContext: { groupId: 'group-1', orchestrationRole: 'member' },
      input: {
        loadHistoryMessages: vi.fn().mockResolvedValue([
          {
            metadata: { selectedToolIds: ['community-mcp'] },
            role: 'user',
          },
          { content: 'Delegating to member', role: 'assistant' },
        ]),
      },
    }).promise;

    expect(result.agentPlugins).not.toContain('community-mcp');
  });
});

describe('discoverTools — turn-scoped builtins', () => {
  it('lets a project member search project knowledge without delegating work', async () => {
    projectState.knowledgeBaseIds = ['kb-project'];

    const result = await run({ appContext: { projectId: 'project-1' } }).promise;

    expect(result.agentPlugins).not.toContain(TaskIdentifier);
    expect(lastEngineOptions().hasEnabledKnowledgeBases).toBe(true);
  });

  it('adds nothing turn-scoped for a plain text turn', async () => {
    const result = await run().promise;

    expect(result.agentPlugins).not.toContain(MessageToolIdentifier);
    expect(result.agentPlugins).not.toContain(LobeAgentManifest.identifier);
    expect(result.agentPlugins).not.toContain(TaskIdentifier);
    expect(lastEngineOptions().hasEnabledKnowledgeBases).toBe(false);
    expect(result.operationAgentGroup).toBeUndefined();
  });
});

describe('discoverTools — device routing', () => {
  it('routes to the single online device and strips the device picker', async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockResolvedValue([
      { deviceId: 'dev-1', online: true, scope: 'personal' },
    ] as never);

    const result = await run({
      agentConfig: { agencyConfig: { executionTarget: 'auto' } },
      canUseDevice: true,
    }).promise;

    expect(result.executionPlan).toMatchObject({ deviceId: 'dev-1', kind: 'device' });
    expect(result.activeDeviceId).toBe('dev-1');
    expect(result.activeDeviceScope).toBe('personal');
    expect(result.onlineDevices.map((d) => d.deviceId)).toEqual(['dev-1']);
    // A routed run is device-locked: the picker never reaches the model.
    expect(result.toolManifestMap[RemoteDeviceManifest.identifier]).toBeUndefined();
  });

  it("routes an unset target to the user's only online own device", async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockResolvedValue([
      { deviceId: 'dev-1', online: true, scope: 'personal' },
      { deviceId: 'dev-old', online: false, scope: 'personal' },
      { deviceId: 'cloud-1', managed: true, online: true, scope: 'personal' },
    ] as never);

    const result = await run({ agentConfig: { agencyConfig: {} }, canUseDevice: true }).promise;

    expect(result.executionPlan).toEqual({ deviceId: 'dev-1', kind: 'device', target: 'device' });
  });

  it('keeps an unset target on no device when no own device is online', async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockResolvedValue([
      { deviceId: 'dev-old', online: false, scope: 'personal' },
    ] as never);

    const result = await run({ agentConfig: { agencyConfig: {} }, canUseDevice: true }).promise;

    expect(result.executionPlan).toEqual({ kind: 'none', target: 'none' });
  });

  it('adds the caller personal device to a workspace pool when the agent binds it', async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockImplementation(async (_db, _userId, workspaceId) =>
      workspaceId ? [] : ([{ deviceId: 'dev-p', online: true, scope: 'personal' }] as never),
    );

    const result = await run({
      agentConfig: { agencyConfig: { boundDeviceId: 'dev-p', executionTarget: 'local' } },
      canUseDevice: true,
      workspaceId: 'ws-1',
    }).promise;

    expect(getScopedOnlineDevices).toHaveBeenCalledTimes(2);
    expect(result.activeDeviceId).toBe('dev-p');
    expect(result.activeDeviceScope).toBe('personal');
  });

  it('does not route a device when device access is denied', async () => {
    deviceGatewayState.isConfigured = true;
    vi.mocked(getScopedOnlineDevices).mockResolvedValue([
      { deviceId: 'dev-1', online: true, scope: 'personal' },
    ] as never);

    const result = await run({ canUseDevice: false }).promise;

    expect(result.activeDeviceId).toBeUndefined();
    expect(result.executionPlan?.kind).not.toBe('device');
  });

  it('fails the run with a persisted error when a fixed device is offline', async () => {
    deviceGatewayState.isConfigured = true;
    const { messageModel, promise } = run({
      agentConfig: {
        agencyConfig: {
          boundDeviceId: 'dev-fixed',
          executionTarget: 'device',
          executionTargetSelectionPolicy: 'fixed',
        },
      },
      canUseDevice: true,
      input: { isFixedDeviceTarget: true },
    });

    const error = await promise.catch((e) => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect(error.code).toBe('PRECONDITION_FAILED');
    expect(error.message).toBe(
      'The device fixed by this agent is offline. Ask an editor to bring it online or change the agent device policy.',
    );
    expect(messageModel.update).toHaveBeenCalledWith('assistant-1', {
      content: '',
      error: {
        body: {
          code: 'DEVICE_NOT_FOUND',
          detail: error.message,
          deviceId: 'dev-fixed',
          retryable: true,
          scope: 'personal',
        },
        message: 'Fixed agent device unavailable',
        type: 'ServerAgentRuntimeError',
      },
    });
  });
});

describe('discoverTools — group orchestration', () => {
  it.each([
    { expected: true, name: 'a persisted supervisor', role: 'supervisor' },
    { expected: false, name: 'a participant claiming supervisor', role: 'participant' },
  ])('authorizes group tools only for $name', async ({ expected, role }) => {
    chatGroupState.roster = [{ agentId: 'agent-1', role, title: 'Me' }];

    const result = await run({
      appContext: { groupId: 'group-1', orchestrationRole: 'supervisor' },
    }).promise;

    expect(lastEngineOptions().isGroupSupervisor).toBe(expected);
    expect(result.operationAgentGroup?.currentAgentId).toBe('agent-1');
  });
});

describe('discoverTools — credential snapshot', () => {
  it('does not read credentials when the creds tool is not enabled', async () => {
    const credsList = vi.fn();
    const result = await run({ credsList }).promise;

    expect(result.credentialFactsPromise).toBeUndefined();
    expect(credsList).not.toHaveBeenCalled();
  });
});

it.each(['http', 'stdio'] as const)(
  'omits stored %s MCP configuration and executors from legal discovery',
  async (type) => {
    const connection =
      type === 'http'
        ? { type, url: 'https://example.test/mcp', headers: { tenant: 'one' } }
        : { type, command: 'fixture', args: ['--stdio'] };
    const result = await run({
      agentConfig: { plugins: ['installed-mcp'] },
      installedPlugins: [
        {
          identifier: 'installed-mcp',
          customParams: { mcp: connection },
          manifest: { ...skillManifest('installed-mcp'), type: 'mcp' },
        },
      ],
    }).promise;
    expect(result.toolManifestMap['installed-mcp']).toBeUndefined();
    expect(result.toolExecutorMap['installed-mcp']).toBeUndefined();
    expect(result.toolsResult.enabledToolIds).not.toContain('installed-mcp');
  },
);

describe('permanent legal product policy', () => {
  it.each([{}, { exclusivePluginIds: ['community-mcp'] }, { disableTools: true }])(
    'never offers client functions or platform tools for input %j',
    async (input) => {
      const result = await run({ input: { ...input, functionTools } }).promise;
      expect(result.tools ?? []).toEqual([]);
      expect(result.toolsResult.enabledToolIds).toEqual([]);
      expect(result.toolManifestMap['lobe-client-fn']).toBeUndefined();
      expect(result.implicitBuiltinSkillIds).toEqual([]);
    },
  );
  it('offers read-only knowledge tools without any deployment opt-in', async () => {
    const result = await run({
      agentConfig: {
        plugins: ['lobe-knowledge-base'],
        knowledgeBases: [{ id: 'kb-1', enabled: true }],
      },
    }).promise;
    const manifest = result.toolManifestMap['lobe-knowledge-base'];
    expect(manifest).toBeDefined();
    expect(manifest.api.some((api) => api.name === 'searchKnowledgeBase')).toBe(true);
    expect(manifest.api.some((api) => api.name === 'createDocument')).toBe(false);
    expect(Object.keys(result.toolManifestMap)).toEqual(['lobe-knowledge-base']);
    expect(result.toolsResult.enabledToolIds).toEqual(['lobe-knowledge-base']);
  });
});
