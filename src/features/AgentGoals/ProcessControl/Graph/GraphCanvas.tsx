import type { GoalGraphEdge } from '@lobechat/types';
import { cssVar, Flexbox, Text } from '@lobehub/ui';
import {
  Background,
  BackgroundVariant,
  Controls,
  type Edge as FlowEdge,
  MiniMap,
  type Node as FlowNode,
  type NodeChange,
  Panel,
  ReactFlow,
  useReactFlow,
} from '@xyflow/react';
import { memo, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useIsDark } from '@/hooks/useIsDark';

import { type GoalGraphNodeKind, isContainerKind } from '../../Experiments/model';
import type { GoalNodeView } from '../goalGraphViewModel';
import { buildBatchFlowNodes } from './batchFlowNodes';
import {
  BatchExperimentProbeGroup,
  BatchRetroGroup,
  BatchRoundFrame,
  BatchWavesGroup,
} from './BatchGroups';
import type { BatchModel } from './batchModel';
import { layoutBatchScope } from './batchScopeLayout';
import { ExperimentGroup } from './ExperimentGroup';
import { ExplorationEdge } from './ExplorationEdge';
import { explorationMap } from './explorationMap';
import {
  buildBatchEntries,
  buildBatchRoles,
  buildContainerLayouts,
  buildFlowEdges,
  buildFlowNodes,
  buildGhostFlowEdges,
  buildGhostFlowNodes,
  buildGhostNodes,
  buildOpenBatchIds,
  computeEmphasisById,
  computeInlineHeight,
  createPlaceInMap,
  edgeLabelText,
  nodeSubtitle,
} from './flowGraph';
import { GhostNodeView, GraphNodeView } from './GraphNode';
import { hideKinds, layoutGraph } from './layout';
import { shownMainline } from './mainline';
import { type MeasuredSizes, mergeMeasuredSizes } from './measuredSizes';
import { revealCenter } from './revealNode';
import type { GraphProps, GraphTranslate } from './types';
import { useBatchCopy } from './useBatchCopy';
import { useFitViewOnResize } from './useFitViewOnResize';
import { type GraphViewMode, stageNodeIds } from './viewMode';

const edgeTypes = { exploration: ExplorationEdge };

const nodeTypes = {
  goalBatchExperimentProbe: BatchExperimentProbeGroup,
  goalBatchRetro: BatchRetroGroup,
  goalBatchRound: BatchRoundFrame,
  goalBatchWaves: BatchWavesGroup,
  goalExperiment: GraphNodeView,
  goalExperimentGroup: ExperimentGroup,
  goalGhost: GhostNodeView,
  goalNode: GraphNodeView,
};

/** Frames and groups a click passes through: their own buttons and cards act. */
const PASSIVE_NODE_TYPES = new Set([
  'goalBatchExperimentProbe',
  'goalBatchRetro',
  'goalBatchRound',
  'goalBatchWaves',
  'goalExperimentGroup',
  'goalGhost',
]);

const FIT_VIEW_OPTIONS = { duration: 200, maxZoom: 1, minZoom: 0.05, padding: 0.12 } as const;

export type GraphCanvasProps = Pick<
  GraphProps,
  'bridges' | 'graph' | 'highlightedIds' | 'onSelect' | 'planning' | 'selectedId'
> & {
  className: string;
  collapsed: ReadonlySet<string>;
  fullscreen: boolean;
  hiddenKinds: ReadonlySet<GoalGraphNodeKind>;
  navigation?: ReactNode;
  navigationClassName?: string;
  onEnter: (id: string) => void;
  onInspect: (id: string) => void;
  /** Bump after the frame around the canvas changes size to keep the selection in view. */
  refitKey?: boolean;
  /** The batch entered on its own: its units as a grid, round by round. */
  scopeBatch?: BatchModel;
  showMainline: boolean;
  view: GraphViewMode;
};

export const GraphCanvas = memo<GraphCanvasProps>(
  ({
    bridges: hostBridges,
    className,
    collapsed,
    fullscreen,
    graph,
    hiddenKinds,
    highlightedIds,
    navigation,
    navigationClassName,
    onEnter,
    onInspect,
    onSelect,
    planning,
    refitKey,
    scopeBatch,
    selectedId,
    showMainline,
    view,
  }) => {
    const { fitView, getInternalNode, getViewport, setCenter } = useReactFlow();
    const hasNavigation = !!navigation;
    const fitOptions = useMemo(
      () => ({
        ...FIT_VIEW_OPTIONS,
        // Keep fitted nodes below the canvas navigation, including fullscreen controls.
        padding: hasNavigation
          ? {
              bottom: '12%' as const,
              left: '12%' as const,
              right: '12%' as const,
              top: fullscreen ? ('160px' as const) : ('80px' as const),
            }
          : FIT_VIEW_OPTIONS.padding,
      }),
      [fullscreen, hasNavigation],
    );
    const { t } = useTranslation('chat');
    const translate = useCallback<GraphTranslate>(
      (key, options) => String(t(key as never, options as never)),
      [t],
    );
    const containerRef = useRef<HTMLDivElement>(null);
    const subtitleOf = useCallback(
      (item: GoalNodeView) => nodeSubtitle(item, translate),
      [translate],
    );
    const edgeLabel = useCallback(
      (kind: GoalGraphEdge['kind']) => edgeLabelText(kind, translate),
      [translate],
    );
    const isDarkMode = useIsDark();

    const hasContainers = graph.nodes.some((item) => isContainerKind(item.node.kind));
    const batchCopy = useBatchCopy();
    // Every batch gets its read model (the folded card summarizes it); only an
    // open one lays its trials, gate and waves out on the map.
    const batches = useMemo(() => buildBatchEntries(graph, collapsed), [graph, collapsed]);
    const batchRoles = useMemo(() => buildBatchRoles(batches, scopeBatch), [batches, scopeBatch]);
    const containerLayouts = useMemo(() => buildContainerLayouts(batches), [batches]);
    const map = useMemo(
      () =>
        explorationMap(
          graph.nodes.map((item) => item.node),
          graph.edges,
          collapsed,
          hiddenKinds,
          containerLayouts,
        ),
      [graph, collapsed, hiddenKinds, containerLayouts],
    );
    const baseNodes = hasContainers
      ? map.nodes
      : graph.nodes
          .map((item) => item.node)
          .filter((node) => view === 'all' || stageNodeIds(graph).has(node.id));
    const { bridges, visibleIds } = useMemo(() => {
      const hidden = hideKinds(baseNodes, graph.edges, hiddenKinds);
      const shown = (hostBridges ?? []).filter(
        (bridge) =>
          hidden.visibleIds.has(bridge.sourceNodeId) && hidden.visibleIds.has(bridge.targetNodeId),
      );
      return { ...hidden, bridges: [...hidden.bridges, ...shown] };
    }, [baseNodes, graph.edges, hiddenKinds, hostBridges]);

    // A card's height follows its content — a long title wraps to four lines —
    // so the per-kind estimate stacked the next rank into the cards above it.
    // The first pass lays out on the estimate; once React Flow has measured the
    // cards, the map lays out again on what is actually on screen.
    const [measuredSizes, setMeasuredSizes] = useState<MeasuredSizes>({});
    const handleNodesChange = useCallback((changes: NodeChange[]) => {
      setMeasuredSizes((previous) => mergeMeasuredSizes(previous, changes));
    }, []);
    const scopeLayout = useMemo(
      () =>
        scopeBatch ? layoutBatchScope(graph, scopeBatch, visibleIds, measuredSizes) : undefined,
      [graph, scopeBatch, visibleIds, measuredSizes],
    );
    const positions = scopeLayout
      ? scopeLayout.boxes
      : hasContainers
        ? map.boxes
        : layoutGraph(
            baseNodes.filter((node) => visibleIds.has(node.id)),
            [
              ...graph.edges,
              ...bridges.map((bridge) => ({ ...bridge, kind: 'leads_to' as const })),
            ],
            measuredSizes,
          );

    const ghosts = useMemo(
      () => buildGhostNodes(planning, graph, positions),
      [planning, graph, positions],
    );
    const inlineHeight = useMemo(
      () => computeInlineHeight(positions, ghosts, hasContainers),
      [positions, ghosts, hasContainers],
    );
    const ghostFlowNodes = useMemo(() => buildGhostFlowNodes(ghosts), [ghosts]);
    const mainline = useMemo(() => shownMainline(graph, showMainline), [graph, showMainline]);
    const emphasisById = useMemo(
      () => computeEmphasisById(mainline, graph, baseNodes),
      [mainline, graph, baseNodes],
    );
    // An open batch draws no frame: its pieces sit on the map at the batch's
    // own slot, under whatever holds the batch.
    const openBatchIds = useMemo(() => buildOpenBatchIds(batches), [batches]);
    const placeInMap = useCallback(
      (
        id: string,
        box: Parameters<typeof createPlaceInMap>[2][string] | undefined,
        owner?: string,
      ) => createPlaceInMap(map.parents, openBatchIds, positions, hasContainers)(id, box, owner),
      [map.parents, openBatchIds, positions, hasContainers],
    );

    const flowNodes: FlowNode[] = useMemo(
      () =>
        buildFlowNodes({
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
          parents: map.parents,
          placeInMap,
          positions,
          scopeBatch,
          selectedId,
          subtitleOf,
          t: translate,
          visibleIds,
        }),
      [
        graph,
        baseNodes,
        highlightedIds,
        visibleIds,
        positions,
        selectedId,
        subtitleOf,
        translate,
        collapsed,
        onInspect,
        onEnter,
        onSelect,
        map.parents,
        measuredSizes,
        emphasisById,
        batches,
        batchRoles,
        batchCopy,
        openBatchIds,
        placeInMap,
        scopeBatch,
      ],
    );

    // The synthetic groups an open batch is drawn with: its trials, each
    // round's waves and the frame each round's nodes sit in. They are not graph
    // nodes; their cards and squares open the real node underneath.
    const batchFlowNodes: FlowNode[] = useMemo(
      () =>
        buildBatchFlowNodes({
          batches,
          byId: graph.byId,
          onEnter,
          onSelect,
          placeInMap,
          visibleIds,
        }),
      [batches, visibleIds, graph.byId, onEnter, onSelect, placeInMap],
    );

    const flowEdges: FlowEdge[] = useMemo(
      () =>
        buildFlowEdges({
          batches,
          bridges,
          edgeLabel,
          emphasisById,
          graph,
          hasContainers,
          highlightedIds,
          isDarkMode,
          mainline,
          mapEdges: map.edges,
          scopeLayout,
          selectedId,
          t: translate,
          visibleIds,
        }),
      [
        scopeLayout,
        batches,
        graph,
        visibleIds,
        bridges,
        selectedId,
        edgeLabel,
        hasContainers,
        map.edges,
        translate,
        mainline,
        emphasisById,
        highlightedIds,
        isDarkMode,
      ],
    );

    const ghostFlowEdges = useMemo(() => buildGhostFlowEdges(ghosts), [ghosts]);
    const allNodes = useMemo(
      () => [...flowNodes, ...batchFlowNodes, ...ghostFlowNodes],
      [flowNodes, batchFlowNodes, ghostFlowNodes],
    );
    const allEdges = useMemo(() => [...flowEdges, ...ghostFlowEdges], [flowEdges, ghostFlowEdges]);

    // The inline map is a framed overview, so keep it fitted to the space left by
    // the detail panel. Fullscreen keeps its existing user-navigation behavior.
    useFitViewOnResize(containerRef, fitView, fitOptions, !fullscreen);

    useEffect(() => {
      const timer = setTimeout(() => fitView(fitOptions), 30);
      return () => clearTimeout(timer);
    }, [view, collapsed, allNodes.length, hiddenKinds, fitView, fitOptions]);

    // The portal panel borrows width from the canvas. Refitting the whole map
    // when it slid open rescaled the graph on every first click; keep the zoom
    // and only pan when the selected card ended up under the panel. Wait out
    // the slide animation, or the canvas is measured mid-transition.
    useEffect(() => {
      if (refitKey === undefined || !selectedId) return;
      const timer = setTimeout(() => {
        const node = getInternalNode(selectedId);
        const container = containerRef.current;
        if (!node || !container) return;
        const viewport = getViewport();
        const { height, width } = container.getBoundingClientRect();
        const center = revealCenter(
          {
            ...node.internals.positionAbsolute,
            height: node.measured.height ?? 0,
            width: node.measured.width ?? 0,
          },
          viewport,
          { height, width },
        );
        if (center) void setCenter(center.x, center.y, { duration: 200, zoom: viewport.zoom });
      }, 280);
      return () => clearTimeout(timer);
    }, [refitKey, selectedId, getInternalNode, getViewport, setCenter]);

    return (
      <div
        className={className}
        ref={containerRef}
        style={fullscreen ? undefined : { height: inlineHeight }}
      >
        {/* Embedded graphs keep ordinary scrolling available to the page.
            Both views support drag, pinch, double-click and zoom controls;
            fullscreen also uses two-finger scrolling to pan. */}
        {graph.nodes.length === 0 && !planning && (
          <Flexbox
            align={'center'}
            justify={'center'}
            padding={24}
            style={{ inset: 0, pointerEvents: 'none', position: 'absolute', zIndex: 1 }}
          >
            <Text type={'secondary'}>{t('goalExperiment.emptyGraph')}</Text>
          </Flexbox>
        )}
        <ReactFlow
          fitView
          panOnDrag
          zoomOnDoubleClick
          zoomOnPinch
          edgeTypes={edgeTypes}
          edges={allEdges}
          fitViewOptions={fitOptions}
          maxZoom={1.5}
          minZoom={0.03}
          nodeTypes={nodeTypes}
          nodes={allNodes}
          nodesConnectable={false}
          nodesDraggable={false}
          panOnScroll={fullscreen}
          preventScrolling={fullscreen}
          proOptions={{ hideAttribution: true }}
          zoomOnScroll={false}
          onNodesChange={handleNodesChange}
          onNodeClick={(_, node) => {
            if (!PASSIVE_NODE_TYPES.has(node.type ?? '')) onSelect(node.id);
          }}
        >
          {navigation && (
            <Panel className={navigationClassName} position={'top-left'}>
              {navigation}
            </Panel>
          )}
          <Background
            color={cssVar.colorBorderSecondary}
            gap={18}
            size={1}
            variant={BackgroundVariant.Dots}
          />
          {fullscreen && (
            <MiniMap
              pannable
              zoomable
              maskColor={cssVar.colorFillSecondary}
              nodeStrokeColor={cssVar.colorBorder}
              position={'bottom-left'}
              style={{ background: cssVar.colorBgContainer }}
              nodeColor={(node) =>
                PASSIVE_NODE_TYPES.has(node.type ?? '')
                  ? cssVar.colorFillTertiary
                  : cssVar.colorTextSecondary
              }
            />
          )}
          <Controls fitViewOptions={fitOptions} position={'bottom-right'} showInteractive={false} />
        </ReactFlow>
      </div>
    );
  },
);

GraphCanvas.displayName = 'GoalGraphCanvas';
