import type { GoalGraphEdge } from '@lobechat/types';
import { experimentMembers } from '@lobechat/utils/goalGraph';
import { type Edge as FlowEdge, MarkerType, type Node as FlowNode } from '@xyflow/react';
import { HandIcon } from 'lucide-react';

import { TASK_STATUS_VISUALS } from '@/components/ExecutionStatus';

import { graphNodeKind, graphNodeLabel, isContainerKind } from '../../Experiments/model';
import { type GoalGraphView, type GoalNodeView, isRunningNode } from '../goalGraphViewModel';
import { type BatchLayout, layoutBatch } from './batchLayout';
import { type BatchModel, buildBatchModel } from './batchModel';
import { type BatchScopeLayout, batchStageId, batchStages } from './batchScopeLayout';
import { edgeDirection } from './edgeRouting';
import type { ExperimentGroupData } from './ExperimentGroup';
import { batchContainerStatus } from './experimentStatus';
import type { GraphNodeData } from './GraphNode';
import { type GraphBridge, type LayoutBox, NODE_WIDTH } from './layout';
import {
  edgeMarkerColor,
  type EdgeTone,
  edgeTone,
  isNodeDimmed,
  type Mainline,
  type MainlineEmphasis,
  nodeEmphasis,
} from './mainline';
import { flowNodeSize } from './measuredSizes';
import type {
  BatchEntry,
  BatchRole,
  BatchStageScope,
  BuildFlowNodesInput,
  GhostNode,
  GraphTranslate,
  PlaceInMap,
} from './types';

/** Ghost placeholders rendered beneath the problem while planning runs. */
export const GHOST_COUNT = 3;
export const GHOST_GAP = 32;
export const GHOST_RANK_GAP = 56;
export const GHOST_HEIGHT = 88;

const joinClasses = (...names: Array<string | false | undefined>) =>
  names.filter(Boolean).join(' ');

export const nodeSubtitle = (view: GoalNodeView, t: GraphTranslate): string => {
  const { node } = view;
  switch (node.kind) {
    case 'decision': {
      return node.status === 'waiting'
        ? t('goalProcess.tag.needsDecision')
        : (view.humanTouches[0]?.resolution ?? node.description?.slice(0, 32) ?? '');
    }
    case 'finding': {
      return view.producedBy?.title ?? '';
    }
    case 'problem': {
      return node.status === 'resolved'
        ? t('goalProcess.node.answered')
        : t('goalProcess.node.unanswered');
    }
    default: {
      return node.description?.slice(0, 34) ?? '';
    }
  }
};

export const edgeLabelText = (
  kind: GoalGraphEdge['kind'],
  t: GraphTranslate,
): string | undefined => {
  switch (kind) {
    case 'answers': {
      return t('goalExperiment.answers');
    }
    case 'contains': {
      return undefined;
    }
    case 'derived_from': {
      return t('goalExperiment.continuedFrom');
    }
    case 'contradicts': {
      return t('goalProcess.edge.contradicts');
    }
    // `depends_on` is drawn blocker -> blocked as a dashed edge — the dash
    // already reads as "blocked on"; any word on it invites a backwards
    // reading, so it carries no label.
    case 'investigates': {
      return t('goalProcess.edge.investigates');
    }
    case 'leads_to': {
      return t('goalProcess.edge.leadsTo');
    }
    case 'produces': {
      return t('goalProcess.edge.produces');
    }
    case 'supports': {
      return t('goalProcess.edge.supports');
    }
    // `decomposes` is the skeleton of the map; labelling every branch edge is noise.
    default: {
      return undefined;
    }
  }
};

export const buildBatchEntries = (
  graph: GoalGraphView,
  collapsed: ReadonlySet<string>,
): Map<string, BatchEntry> => {
  const result = new Map<string, BatchEntry>();
  for (const item of graph.nodes) {
    if (item.node.kind !== 'batch') continue;
    const model = buildBatchModel(graph, item.node.id);
    const layout = collapsed.has(item.node.id) ? undefined : layoutBatch(graph, model);
    result.set(item.node.id, { layout, model });
  }
  return result;
};

export const buildBatchRoles = (
  batches: ReadonlyMap<string, BatchEntry>,
  scopeBatch?: BatchModel,
): Map<string, BatchRole> => {
  const result = new Map<string, BatchRole>();
  const open = [...batches.values()].flatMap(({ layout, model }) => (layout ? [model] : []));
  for (const model of scopeBatch ? [...open, scopeBatch] : open) {
    for (const round of model.rounds) {
      if (round.templateId) result.set(round.templateId, { kind: 'template', model, round });
      if (round.assayId) result.set(round.assayId, { kind: 'assay', model, round });
    }
  }
  return result;
};

export const buildContainerLayouts = (
  batches: ReadonlyMap<string, BatchEntry>,
): Map<string, BatchLayout> =>
  new Map(
    [...batches].flatMap(([id, { layout }]) =>
      layout ? [[id, layout] as [string, BatchLayout]] : [],
    ),
  );

export const buildOpenBatchIds = (batches: ReadonlyMap<string, BatchEntry>): Set<string> =>
  new Set([...batches].flatMap(([id, { layout }]) => (layout ? [id] : [])));

export const buildBatchStageScopes = (graph: GoalGraphView): Map<string, BatchStageScope> => {
  const shape = { edges: graph.edges, nodes: graph.nodes.map((item) => item.node) };
  const result = new Map<string, BatchStageScope>();
  for (const item of graph.nodes) {
    if (item.node.kind !== 'batch') continue;
    const model = buildBatchModel(graph, item.node.id);
    const members = experimentMembers(shape, item.node.id);
    for (const stage of batchStages(graph, model, members))
      result.set(batchStageId(item.node.id, stage.revision), {
        members: new Set([...stage.headers, ...stage.units]),
        model,
        revision: stage.revision,
      });
  }
  return result;
};

export const buildGhostNodes = (
  planning: boolean | undefined,
  graph: GoalGraphView,
  positions: Record<string, LayoutBox>,
): GhostNode[] => {
  if (!planning) return [];
  const problem = graph.nodes.find((item) => item.node.kind === 'problem');
  const box = problem ? positions[problem.node.id] : undefined;
  const centerX = box ? box.x + box.width / 2 : 0;
  const y = box ? box.y + box.height + GHOST_RANK_GAP : 0;
  const width = NODE_WIDTH.task;
  const total = width * GHOST_COUNT + GHOST_GAP * (GHOST_COUNT - 1);
  return Array.from({ length: GHOST_COUNT }, (_, i) => ({
    id: `goal-ghost-${i}`,
    sourceId: problem && box ? problem.node.id : undefined,
    x: centerX - total / 2 + i * (width + GHOST_GAP),
    y,
  }));
};

// Inline, the canvas hugs its content: a two-node graph in a fixed 560px
// frame is mostly empty margin, and `fitView` then shrinks the nodes to
// fill it. Sizing the frame from the layout keeps small graphs at natural
// node scale; 560px stays the ceiling so large graphs still zoom out.
export const computeInlineHeight = (
  positions: Record<string, LayoutBox>,
  ghosts: GhostNode[],
  hasContainers: boolean,
): number => {
  const boxes = Object.values(positions);
  if (boxes.length === 0 && ghosts.length === 0) return 216;
  const top = Math.min(...boxes.map((box) => box.y), ...ghosts.map((ghost) => ghost.y));
  const bottom = Math.max(
    ...boxes.map((box) => box.y + box.height),
    ...ghosts.map((ghost) => ghost.y + GHOST_HEIGHT),
  );
  return Math.min(hasContainers ? 760 : 560, Math.max(216, bottom - top + 72));
};

export const buildGhostFlowNodes = (ghosts: GhostNode[]): FlowNode[] =>
  ghosts.map((ghost) => ({
    data: {},
    draggable: false,
    id: ghost.id,
    position: { x: ghost.x, y: ghost.y },
    selectable: false,
    type: 'goalGhost',
    width: NODE_WIDTH.task,
  }));

export const buildGhostFlowEdges = (ghosts: GhostNode[]): FlowEdge[] =>
  ghosts
    .filter((ghost) => ghost.sourceId)
    .map((ghost) => ({
      animated: true,
      id: `${ghost.id}-edge`,
      source: ghost.sourceId!,
      target: ghost.id,
      type: 'default',
    }));

export const computeEmphasisById = (
  mainline: Mainline | undefined,
  graph: GoalGraphView,
  baseNodes: GoalGraphView['nodes'][number]['node'][],
): Map<string, MainlineEmphasis> => {
  const result = new Map<string, MainlineEmphasis>();
  if (!mainline) return result;
  const shape = { edges: graph.edges, nodes: graph.nodes.map((view) => view.node) };
  for (const node of baseNodes) {
    const members = isContainerKind(node.kind) ? experimentMembers(shape, node.id, false) : [];
    result.set(node.id, nodeEmphasis(mainline, node, members));
  }
  return result;
};

export const createPlaceInMap =
  (
    parents: ReadonlyMap<string, string>,
    openBatchIds: ReadonlySet<string>,
    positions: Record<string, LayoutBox>,
    hasContainers: boolean,
  ): PlaceInMap =>
  (id, box, owner = parents.get(id)) => {
    const x = box?.x ?? 0;
    const y = box?.y ?? 0;
    if (owner && openBatchIds.has(owner)) {
      const slot = positions[owner];
      return {
        parentId: hasContainers ? parents.get(owner) : undefined,
        position: { x: x + (slot?.x ?? 0), y: y + (slot?.y ?? 0) },
      };
    }
    return { parentId: hasContainers ? owner : undefined, position: { x, y } };
  };

export const buildFlowNodes = ({
  baseNodes,
  batchCopy,
  batchRoles,
  batches,
  collapsed,
  emphasisById,
  graph,
  highlightedIds,
  measuredSizes,
  onEnter,
  onInspect,
  onSelect,
  openBatchIds,
  parents,
  placeInMap,
  positions,
  scopeBatch,
  selectedId,
  subtitleOf,
  t,
  visibleIds,
}: BuildFlowNodesInput): FlowNode[] => {
  const shape = { edges: graph.edges, nodes: graph.nodes.map((view) => view.node) };
  return baseNodes
    .filter((node) => visibleIds.has(node.id) && !openBatchIds.has(node.id))
    .map((node) => {
      const item = graph.byId[node.id];
      const box = positions[item.node.id];
      const batchRole = batchRoles.get(item.node.id);
      const inBatch =
        !!scopeBatch || (!!parents.get(item.node.id) && batches.has(parents.get(item.node.id)!));
      const waiting = item.node.kind === 'decision' && item.node.status === 'waiting';
      // Inside a batch a decision is a plain card: the hand glyph and a blue
      // chip say a person is needed, without the orange gate frame.
      const isGate = waiting && !inBatch;
      const emphasis = emphasisById.get(item.node.id);
      const highlighted = highlightedIds?.has(item.node.id) ?? false;
      const rolloutState = graph.goal.config?.rolloutState;
      const data: GraphNodeData = {
        containerStatus:
          item.node.kind === 'batch' && rolloutState?.batchNodeId === item.node.id
            ? batchContainerStatus(rolloutState.phase)
            : undefined,
        // Not started and still blocked — it is context, not the story.
        // Once the report marked a mainline, everything off it is context too.
        // Inside a batch the gate's own chip says it is locked; a settled
        // side decision steps back instead.
        // An entered batch is the units themselves: only a superseded one steps back.
        dim: scopeBatch
          ? item.isStale
          : inBatch
            ? !batchRole && item.node.status === 'resolved'
            : isNodeDimmed({
                blocked: item.node.status === 'proposed' && item.blockers.length > 0,
                emphasis,
                highlighted,
              }),
        highlighted,
        isGate,
        kind: graphNodeKind(graph, item),
        mainline: emphasis === 'mainline',
        memberCount: experimentMembers(shape, item.node.id, false).size,
        presentation:
          batchRole?.kind === 'template'
            ? batchCopy.template(batchRole.round, item, batchRole.model)
            : batchRole?.kind === 'assay'
              ? batchCopy.gate(batchRole.round, batchRole.model)
              : inBatch && item.node.kind === 'decision'
                ? {
                    icon: HandIcon,
                    ...(waiting
                      ? {
                          chip: {
                            ...TASK_STATUS_VISUALS.paused,
                            text: t('goalProcess.tag.needsDecision'),
                          },
                        }
                      : {}),
                  }
                : undefined,
        running: isRunningNode(item),
        selected: selectedId === item.node.id,
        stale: item.isStale,
        subtitle: subtitleOf(item),
        view: item,
      };
      const expanded = isContainerKind(item.node.kind) && !collapsed.has(item.node.id);
      const type = expanded
        ? 'goalExperimentGroup'
        : isContainerKind(graphNodeKind(graph, item))
          ? 'goalExperiment'
          : 'goalNode';
      const measured = measuredSizes[item.node.id];
      const slot = placeInMap(item.node.id, box);
      return {
        ariaLabel: graphNodeLabel(
          t(`goalProcess.kind.${graphNodeKind(graph, item)}`),
          item.node.title,
          item.seq,
        ),
        data: expanded
          ? ({
              ...data,
              onEnter: () => onEnter(item.node.id),
              onInspect: () => onInspect(item.node.id),
              onToggle: () => onSelect(item.node.id),
            } satisfies ExperimentGroupData)
          : data,
        draggable: false,
        id: item.node.id,
        parentId: slot.parentId,
        position: slot.position,
        type,
        width: box?.width ?? NODE_WIDTH[item.node.kind],
        ...(expanded ? { style: { height: box.height, width: box.width } } : {}),
        ...flowNodeSize(type, measured, box?.height),
      } satisfies FlowNode;
    });
};

export interface BuildFlowEdgesInput {
  batches: ReadonlyMap<string, BatchEntry>;
  bridges: GraphBridge[];
  edgeLabel: (kind: GoalGraphEdge['kind']) => string | undefined;
  emphasisById: ReadonlyMap<string, MainlineEmphasis>;
  graph: GoalGraphView;
  hasContainers: boolean;
  highlightedIds?: ReadonlySet<string>;
  isDarkMode: boolean;
  mainline: Mainline | undefined;
  mapEdges: Parameters<typeof explorationMapEdgesFallback>[0];
  scopeLayout?: BatchScopeLayout;
  selectedId?: string;
  t: GraphTranslate;
  visibleIds: ReadonlySet<string>;
}

const explorationMapEdgesFallback = (edges: GoalGraphView['edges']) => edges;

export const buildFlowEdges = ({
  batches,
  bridges,
  edgeLabel,
  emphasisById,
  graph,
  hasContainers,
  highlightedIds,
  isDarkMode,
  mainline,
  mapEdges,
  scopeLayout,
  selectedId,
  t,
  visibleIds,
}: BuildFlowEdgesInput): FlowEdge[] => {
  const marker = {
    color: edgeMarkerColor(undefined, isDarkMode),
    height: 12,
    type: MarkerType.ArrowClosed,
    width: 12,
  };
  const mainlineMarker = { ...marker, color: edgeMarkerColor('mainline', isDarkMode) };
  const detourMarker = { ...marker, color: edgeMarkerColor('detour', isDarkMode) };
  const isMainlineCard = (id: string) => emphasisById.get(id) === 'mainline';
  const toneOf = (edge: Parameters<typeof edgeTone>[1]) =>
    edgeTone(mainline, edge, isMainlineCard, highlightedIds);
  const markerOf = (tone: EdgeTone) =>
    tone === 'mainline' ? mainlineMarker : tone === 'detour' ? detourMarker : marker;
  const lanes = new Map<string, number>();

  // Inside an entered batch the units do not lead to one another: the grid
  // draws only each round's plan -> gate.
  const direct = (scopeLayout ? [] : hasContainers ? mapEdges : graph.edges)
    .filter((edge) => visibleIds.has(edge.sourceNodeId) && visibleIds.has(edge.targetNodeId))
    .map((edge) => {
      // An open batch has no card of its own: a link to it lands on its first piece.
      const [rawSource, rawTarget] = edgeDirection(edge);
      const source = batches.get(rawSource)?.layout?.entryId ?? rawSource;
      const target = batches.get(rawTarget)?.layout?.entryId ?? rawTarget;
      const pair = `${source}/${target}`;
      const lane = lanes.get(pair) ?? 0;
      lanes.set(pair, lane + 1);
      const hot = selectedId === edge.sourceNodeId || selectedId === edge.targetNodeId;
      const tone = toneOf(edge);
      return {
        className: joinClasses(
          (edge.kind === 'depends_on' || ('projected' in edge && edge.projected === true)) &&
            'goal-dep',
          hot && 'goal-hot',
          tone && `goal-${tone}`,
        ),
        data: { lane },
        id: edge.id,
        label:
          'projected' in edge && edge.projected === true
            ? t('goalExperiment.projectedRelation', {
                relation: edgeLabel(edge.kind) ?? edge.kind,
              })
            : edgeLabel(edge.kind),
        labelShowBg: true,
        markerEnd: markerOf(tone),
        source,
        target,
        type: hasContainers ? 'exploration' : 'default',
      } satisfies FlowEdge;
    });

  // A bridge stands in for a chain through hidden nodes: dashed like other
  // indirect relations, and never named — any relation word would claim
  // something the hidden hop may not have. Only how far it skips is said.
  const bridged = bridges.map((bridge) => {
    const hot = selectedId === bridge.sourceNodeId || selectedId === bridge.targetNodeId;
    const id = `bridge:${bridge.sourceNodeId}:${bridge.targetNodeId}`;
    const tone = toneOf({ ...bridge, bridge: true, id });
    return {
      className: joinClasses('goal-dep', hot && 'goal-hot', tone && `goal-${tone}`),
      id,
      ...(bridge.hops
        ? {
            label: t('goalProcess.graph.bridgeHops', { count: bridge.hops }),
            labelShowBg: true,
          }
        : {}),
      markerEnd: markerOf(tone),
      source: bridge.sourceNodeId,
      target: bridge.targetNodeId,
      type: 'default',
    } satisfies FlowEdge;
  });

  // An open batch's own chain, drawn as ordinary map links.
  const placed = new Set(visibleIds);
  for (const { layout } of batches.values())
    for (const group of layout?.groups ?? []) placed.add(group.id);
  const chained = [...batches.values()].flatMap(({ layout }) =>
    (layout?.edges ?? [])
      .filter((edge) => placed.has(edge.source) && placed.has(edge.target))
      .map(
        (edge) =>
          ({
            data: { lane: 0 },
            id: edge.id,
            ...(edge.label ? { label: t('goalBatch.round.reviseEdge'), labelShowBg: true } : {}),
            markerEnd: marker,
            source: edge.source,
            sourceHandle: edge.sourceHandle,
            target: edge.target,
            targetHandle: edge.targetHandle,
            type: 'exploration',
          }) satisfies FlowEdge,
      ),
  );

  const scoped = (scopeLayout?.edges ?? []).map(
    (edge) =>
      ({
        data: { lane: 0 },
        id: edge.id,
        markerEnd: marker,
        source: edge.source,
        target: edge.target,
        type: 'exploration',
      }) satisfies FlowEdge,
  );

  return [...direct, ...(scopeLayout ? [] : bridged), ...chained, ...scoped];
};
