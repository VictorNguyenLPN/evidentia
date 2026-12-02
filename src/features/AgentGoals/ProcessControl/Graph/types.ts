import type { ReactNode } from 'react';

import type { GoalGraphNodeKind } from '../../Experiments/model';
import type { GoalGraphView, GoalNodeView } from '../goalGraphViewModel';
import type { BatchLayout } from './batchLayout';
import type { BatchModel, BatchRound } from './batchModel';
import type { GraphNodeData } from './GraphNode';
import type { GraphBridge, LayoutBox } from './layout';
import type { MainlineEmphasis } from './mainline';

export interface GraphProps {
  /**
   * Schematic links the host adds for a route through nodes it left off the
   * map — a report chapter joining a detour to where it forked.
   */
  bridges?: GraphBridge[];
  /** Header actions after the legend — e.g. a host without fullscreen links out to the goal page. */
  extra?: ReactNode;
  /**
   * Fullscreen is owned by the page: the overlay replaces the page's Portal
   * panel with its own, and only the owner can keep exactly one of the two
   * mounted at a time. A host that cannot give up its panel (the Portal itself)
   * omits `onFullscreenChange`, and the map stays inline.
   */
  fullscreen?: boolean;
  graph: GoalGraphView;
  /** Nodes to call out on the map — a chapter's detours in the report's local map. */
  highlightedIds?: ReadonlySet<string>;
  /**
   * Whether the report's mainline starts highlighted. Off by default, so a
   * finished Goal reads as the plain map until 主线 is clicked in the legend;
   * a report chapter, which is about the mainline, turns it on.
   */
  initialShowMainline?: boolean;
  onFullscreenChange?: (fullscreen: boolean) => void;
  onSelect: (nodeId: string) => void;
  /** The coordinator is still decomposing: show ghost task cards under the problem. */
  planning?: boolean;
  selectedId?: string;
}

/** What a batch member card says about its role: plan vN, or the release gate. */
export type BatchRole = { kind: 'assay' | 'template'; model: BatchModel; round: BatchRound };

export interface BatchEntry {
  layout?: BatchLayout;
  model: BatchModel;
}

export interface BatchStageScope {
  members: Set<string>;
  model: BatchModel;
  revision: number;
}

export type PlaceInMap = (
  id: string,
  box: LayoutBox | undefined,
  owner?: string,
) => { parentId?: string; position: { x: number; y: number } };

export interface GhostNode {
  id: string;
  sourceId?: string;
  x: number;
  y: number;
}

export interface BatchCopy {
  gate: (round: BatchRound, model: BatchModel) => GraphNodeData['presentation'];
  template: (
    round: BatchRound,
    view: GoalNodeView,
    model: BatchModel,
  ) => GraphNodeData['presentation'];
}

export type GraphTranslate = (key: any, options?: Record<string, any>) => string;

export interface BuildFlowNodesInput {
  baseNodes: GoalGraphView['nodes'][number]['node'][];
  batchCopy: BatchCopy;
  batches: ReadonlyMap<string, BatchEntry>;
  batchRoles: ReadonlyMap<string, BatchRole>;
  collapsed: ReadonlySet<string>;
  emphasisById: ReadonlyMap<string, MainlineEmphasis>;
  graph: GoalGraphView;
  highlightedIds?: ReadonlySet<string>;
  measuredSizes: Record<string, { height: number; width: number }>;
  onEnter: (id: string) => void;
  onInspect: (id: string) => void;
  onSelect: (id: string) => void;
  openBatchIds: ReadonlySet<string>;
  parents: ReadonlyMap<string, string>;
  placeInMap: PlaceInMap;
  positions: Record<string, LayoutBox>;
  scopeBatch?: BatchModel;
  selectedId?: string;
  subtitleOf: (view: GoalNodeView) => string;
  t: GraphTranslate;
  visibleIds: ReadonlySet<string>;
}

export type HiddenKind = GoalGraphNodeKind;
