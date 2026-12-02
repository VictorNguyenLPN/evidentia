import { describe, expect, it, vi } from 'vitest';

import type { GoalGraphView, GoalNodeView } from '../goalGraphViewModel';
import {
  buildFlowEdges,
  buildFlowNodes,
  buildGhostFlowEdges,
  buildGhostFlowNodes,
  buildGhostNodes,
  computeInlineHeight,
  createPlaceInMap,
  edgeLabelText,
  GHOST_COUNT,
  GHOST_HEIGHT,
  nodeSubtitle,
} from './flowGraph';

const t = (key: string, options?: Record<string, unknown>) =>
  options ? `${key}:${JSON.stringify(options)}` : key;

const makeNodeView = (
  id: string,
  kind: GoalNodeView['node']['kind'],
  overrides: Partial<GoalNodeView['node']> = {},
  viewOverrides: Partial<GoalNodeView> = {},
): GoalNodeView =>
  ({
    blockers: [],
    humanTouches: [],
    isStale: false,
    node: {
      createdAt: '2026-01-01T00:00:00Z',
      goalId: 'g1',
      id,
      kind,
      status: 'pending',
      title: `Title ${id}`,
      updatedAt: '2026-01-01T00:00:00Z',
      ...overrides,
    },
    seq: 1,
    tasks: [],
    ...viewOverrides,
  }) as unknown as GoalNodeView;

const makeGraph = (views: GoalNodeView[], edges: GoalGraphView['edges'] = []): GoalGraphView =>
  ({
    byId: Object.fromEntries(views.map((view) => [view.node.id, view])),
    edges,
    goal: { config: {}, id: 'g1', title: 'Goal 1' },
    nodes: views,
    report: undefined,
  }) as unknown as GoalGraphView;

describe('nodeSubtitle', () => {
  it('formats subtitles by node kind and status', () => {
    expect(nodeSubtitle(makeNodeView('d1', 'decision', { status: 'waiting' }), t)).toBe(
      'goalProcess.tag.needsDecision',
    );
    expect(
      nodeSubtitle(
        makeNodeView(
          'd2',
          'decision',
          { description: 'fallback desc', status: 'resolved' },
          { humanTouches: [{ resolution: 'Approved by reviewer' }] as any },
        ),
        t,
      ),
    ).toBe('Approved by reviewer');
    expect(
      nodeSubtitle(
        makeNodeView('f1', 'finding', {}, { producedBy: { title: 'Task Alpha' } as any }),
        t,
      ),
    ).toBe('Task Alpha');
    expect(nodeSubtitle(makeNodeView('p1', 'problem', { status: 'resolved' }), t)).toBe(
      'goalProcess.node.answered',
    );
    expect(nodeSubtitle(makeNodeView('p2', 'problem', { status: 'active' }), t)).toBe(
      'goalProcess.node.unanswered',
    );
    expect(
      nodeSubtitle(makeNodeView('t1', 'task', { description: 'A'.repeat(40) }), t),
    ).toHaveLength(34);
  });
});

describe('edgeLabelText', () => {
  it.each([
    ['answers', 'goalExperiment.answers'],
    ['derived_from', 'goalExperiment.continuedFrom'],
    ['contradicts', 'goalProcess.edge.contradicts'],
    ['investigates', 'goalProcess.edge.investigates'],
    ['leads_to', 'goalProcess.edge.leadsTo'],
    ['produces', 'goalProcess.edge.produces'],
    ['supports', 'goalProcess.edge.supports'],
    ['contains', undefined],
    ['depends_on', undefined],
    ['decomposes', undefined],
  ] as const)('maps edge kind %s to %s', (kind, expected) => {
    expect(edgeLabelText(kind, t)).toBe(expected);
  });
});

describe('ghosts and computeInlineHeight', () => {
  it('builds GHOST_COUNT ghost nodes anchored under the problem box', () => {
    const graph = makeGraph([makeNodeView('p1', 'problem')]);
    expect(buildGhostNodes(false, graph, {})).toEqual([]);

    const ghosts = buildGhostNodes(true, graph, {
      p1: { height: 100, width: 200, x: 50, y: 20 },
    });
    expect(ghosts).toHaveLength(GHOST_COUNT);
    expect(ghosts.every((g) => g.sourceId === 'p1' && g.y === 176)).toBe(true);
    expect(buildGhostFlowNodes(ghosts)).toHaveLength(GHOST_COUNT);
    expect(buildGhostFlowEdges(ghosts)).toHaveLength(GHOST_COUNT);
  });

  it('clamps inline height to [216, 560] for plain graphs and 760 for containers', () => {
    expect(computeInlineHeight({}, [], false)).toBe(216);
    expect(computeInlineHeight({ n1: { height: 800, width: 200, x: 0, y: 0 } }, [], false)).toBe(
      560,
    );
    expect(
      computeInlineHeight(
        { n1: { height: 700, width: 200, x: 0, y: 0 } },
        [{ id: 'g', x: 0, y: 650 }],
        true,
      ),
    ).toBe(Math.min(760, 650 + GHOST_HEIGHT + 72));
  });
});

describe('buildFlowNodes and buildFlowEdges', () => {
  it('builds gate/expanded/dimmed nodes and lane-numbered edges', () => {
    const p1 = makeNodeView('p1', 'problem');
    const e1 = makeNodeView('e1', 'experiment');
    const d1 = makeNodeView('d1', 'decision', { status: 'waiting' });
    const t1 = makeNodeView('t1', 'task', { status: 'proposed' }, { blockers: ['d1'] as any });
    const graph = makeGraph(
      [p1, e1, d1, t1],
      [
        { id: 'ed1', kind: 'leads_to', sourceNodeId: 'p1', targetNodeId: 'd1' } as any,
        { id: 'ed2', kind: 'leads_to', sourceNodeId: 'p1', targetNodeId: 'd1' } as any,
        { id: 'ed3', kind: 'depends_on', sourceNodeId: 'p1', targetNodeId: 'd1' } as any,
      ],
    );
    const visibleIds = new Set(['p1', 'e1', 'd1', 't1']);
    const positions = {
      d1: { height: 80, width: 220, x: 200, y: 0 },
      e1: { height: 240, width: 320, x: 100, y: 100 },
      p1: { height: 80, width: 220, x: 0, y: 0 },
      t1: { height: 80, width: 220, x: 400, y: 0 },
    };
    const parents = new Map<string, string>();
    const openBatchIds = new Set<string>();
    const placeInMap = createPlaceInMap(parents, openBatchIds, positions, true);

    const nodes = buildFlowNodes({
      baseNodes: graph.nodes.map((v) => v.node),
      batchCopy: { gate: vi.fn(), template: vi.fn() },
      batchRoles: new Map(),
      batches: new Map(),
      collapsed: new Set(),
      emphasisById: new Map([['p1', 'mainline']]),
      graph,
      measuredSizes: {},
      onEnter: vi.fn(),
      onInspect: vi.fn(),
      onSelect: vi.fn(),
      openBatchIds,
      parents,
      placeInMap,
      positions,
      selectedId: 'd1',
      subtitleOf: (v) => nodeSubtitle(v, t),
      t,
      visibleIds,
    });

    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    expect(byId.e1.type).toBe('goalExperimentGroup');
    expect((byId.d1.data as any).isGate).toBe(true);
    expect((byId.t1.data as any).dim).toBe(true);
    expect((byId.p1.data as any).mainline).toBe(true);

    const edges = buildFlowEdges({
      batches: new Map(),
      bridges: [{ hops: 2, sourceNodeId: 'p1', targetNodeId: 't1' }],
      edgeLabel: (kind) => edgeLabelText(kind, t),
      emphasisById: new Map([['p1', 'mainline']]),
      graph,
      hasContainers: true,
      isDarkMode: false,
      mainline: { edgeIds: new Set(), nodeIds: new Set(['p1']) },
      mapEdges: graph.edges,
      selectedId: 'd1',
      t,
      visibleIds,
    });

    expect(edges).toHaveLength(4);
    expect(edges[0].data).toEqual({ lane: 0 });
    expect(edges[1].data).toEqual({ lane: 1 });
    expect(edges[2].source).toBe('d1');
    expect(edges[2].target).toBe('p1');
    expect(edges[2].className).toContain('goal-dep');
    expect(edges[2].className).toContain('goal-hot');
    expect(edges[3].id).toBe('bridge:p1:t1');
    expect(edges[3].label).toContain('goalProcess.graph.bridgeHops');
  });
});
