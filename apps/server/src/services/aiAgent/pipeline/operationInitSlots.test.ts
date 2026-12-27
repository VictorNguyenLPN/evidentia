import { WebBrowsingManifest } from '@lobechat/builtin-tool-web-browsing';
import { ToolNameResolver } from '@lobechat/context-engine';
import { describe, expect, it } from 'vitest';

import { applyOperationInitSlots } from '@/server/services/agentRuntime/AgentRuntimeService/operationInitSlots';

import { resolveOperationInitSlots } from './operationInitSlots';

const discovery = (overrides: Record<string, unknown>) =>
  ({
    credentialFactsPromise: Promise.resolve(undefined),
    modelMediaCapabilities: {},
    toolsResult: { enabledToolIds: [] },
    ...overrides,
  }) as any;
const prep = { deviceSystemInfo: { workingDirectory: '/srv/project' } } as any;

it('preserves the public law evidence for every LLM step of the operation', async () => {
  const slots = await resolveOperationInitSlots({
    discovery: discovery({}),
    initialContext: undefined as any,
    prep: {
      ...prep,
      publicLawContext: 'Public document excerpt',
      publicLawSearch: { status: 'found' },
    },
  });

  expect(applyOperationInitSlots({}, slots).world?.publicLawContext).toBe(
    'Public document excerpt',
  );
  expect(applyOperationInitSlots({}, slots).world?.publicLawSearch).toEqual({ status: 'found' });
});

it.each([true, false])(
  'offers web search for an attachment only when selected (%s)',
  async (selected) => {
    const web = WebBrowsingManifest.identifier;
    const name = new ToolNameResolver().generate(web, 'search');
    const tools = [{ function: { name } }, { function: { name: 'other' } }];
    const slots = await resolveOperationInitSlots({
      discovery: discovery({
        searchDecision: { useModelSearch: true },
        tools,
        toolsResult: { enabledToolIds: [web, 'other'] },
      }),
      initialContext: undefined as any,
      prep: {
        ...prep,
        activatableToolIds: [web],
        publicLawSearch: { attachmentAssessment: 'insufficient', webDecision: { selected } },
      },
    });
    expect(slots.searchDecision?.useModelSearch).toBe(selected);
    expect(slots.toolSet.enabledToolIds).toEqual(selected ? [web, 'other'] : ['other']);
    expect(slots.toolSet.activatableToolIds).toEqual(selected ? [web] : []);
    expect(slots.toolSet.tools).toEqual(selected ? tools : tools.slice(1));
  },
);

describe('resolveOperationInitSlots — device binding', () => {
  it('binds a waking managed device to the operation', async () => {
    const slots = await resolveOperationInitSlots({
      discovery: discovery({
        executionPlan: { deviceId: 'managed-a', kind: 'device-wakeable', target: 'device' },
      }),
      initialContext: undefined as any,
      prep,
    });

    expect(slots.activeDeviceId).toBe('managed-a');
    expect(slots.deviceSystemInfo).toEqual({ workingDirectory: '/srv/project' });
  });

  it('keeps the routed device and binds nothing for an unrouted plan', async () => {
    const routed = await resolveOperationInitSlots({
      discovery: discovery({
        activeDeviceId: 'device-a',
        executionPlan: { deviceId: 'device-a', kind: 'device', target: 'device' },
      }),
      initialContext: undefined as any,
      prep,
    });
    const unrouted = await resolveOperationInitSlots({
      discovery: discovery({
        executionPlan: {
          kind: 'device-unrouted',
          reason: 'bound-device-offline',
          target: 'device',
        },
      }),
      initialContext: undefined as any,
      prep,
    });

    expect(routed.activeDeviceId).toBe('device-a');
    expect(unrouted.activeDeviceId).toBeUndefined();
  });
});
