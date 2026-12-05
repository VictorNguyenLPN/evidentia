'use client';

import '@xyflow/react/dist/style.css';

import {
  ActionIcon,
  Button,
  createStaticStyles,
  cssVar,
  cx,
  Flexbox,
  Segmented,
  Text,
} from '@lobehub/ui';
import { ReactFlowProvider } from '@xyflow/react';
import { ChevronRight, Maximize2, X } from 'lucide-react';
import { memo, useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PortalContent } from '@/features/Portal/PortalContent';
import { usePortalPanelWidth } from '@/features/Portal/usePortalPanelWidth';
import { RightPanel } from '@/features/RightPanel';
import { useChatStore } from '@/store/chat';
import { chatPortalSelectors } from '@/store/chat/selectors';

import { type GoalGraphNodeKind, isContainerKind } from '../../Experiments/model';
import { type GoalGraphView, scopeGraphView } from '../goalGraphViewModel';
import { buildBatchStageScopes } from './flowGraph';
import { GraphCanvas } from './GraphCanvas';
import { GraphLegend } from './GraphLegend';
import { GraphTitle } from './GraphTitle';
import { resolveMainline } from './mainline';
import type { GraphProps } from './types';
import { useExplorationNavigation } from './useExplorationNavigation';
import { type GraphViewMode, isStageWholeMap } from './viewMode';

/**
 * The exploration map. Two views: 当前阶段 (what got the goal here plus what the
 * next advance unlocks) and 全图. Edges carry their relation as a label so the
 * map reads without a legend; the legend itself is a kind filter — click 任务
 * or 结论 off and the map relayouts around what remains. Fullscreen is a real
 * overlay, not a taller box, and carries its own right-hand portal panel so
 * node drill-down keeps working.
 */

const styles = createStaticStyles(({ css }) => ({
  canvas: css`
    position: relative;
    width: 100%;
    height: 560px;

    .react-flow__attribution {
      display: none;
    }

    .react-flow__edge-path {
      stroke: ${cssVar.colorBorder};
      stroke-width: 1.25;
    }

    /* Provenance links can cross cards, but must not intercept their actions. */
    .react-flow__edge,
    .react-flow__edge * {
      pointer-events: none;
    }

    .react-flow__edge.goal-dep .react-flow__edge-path {
      stroke-dasharray: 5 4;
    }

    /* A chapter map's detours: the line into a stray card reads in the same
       orange dash as the card's own frame. */
    .react-flow__edge.goal-detour .react-flow__edge-path {
      stroke: ${cssVar.colorWarning};
      stroke-dasharray: 6 4;
      stroke-width: 1.75;
    }

    .react-flow__edge.goal-muted:not(.goal-hot) {
      opacity: 0.25;
    }

    .react-flow__edge.goal-hot .react-flow__edge-path {
      stroke: ${cssVar.colorPrimary};
      stroke-width: 1.75;
    }

    /* Off-mainline lines keep their step-back on the light canvas. On the dark
       one that same border token at a third opacity turns into background, so
       the line is lifted just enough to read; the mainline's lines stay at full
       strength either way, so the hierarchy is not flattened. These
       dark-theme overrides carry higher specificity, so they sit last to keep
       the cascade ascending. */
    html[data-theme='dark'] & .react-flow__edge.goal-muted:not(.goal-hot) {
      opacity: 0.45;
    }

    html[data-theme='dark'] & .react-flow__edge.goal-muted:not(.goal-hot) .react-flow__edge-path {
      stroke: ${cssVar.colorTextQuaternary};
    }

    /* The mainline is carried by its cards' ring; its lines stay ordinary, at
       full strength while the rest steps back. On the dark canvas they take the
       same lifted token as the muted lines so they never read fainter. */
    html[data-theme='dark']
      &
      .react-flow__edge.goal-mainline:not(.goal-hot)
      .react-flow__edge-path {
      stroke: ${cssVar.colorTextQuaternary};
    }

    .react-flow__edge-textbg {
      fill: ${cssVar.colorBgLayout};
    }

    .react-flow__edge-text {
      font-size: 10px;
      fill: ${cssVar.colorTextTertiary};
    }

    .react-flow__controls-button {
      border-color: ${cssVar.colorBorderSecondary};
      background: ${cssVar.colorBgContainer};
      fill: ${cssVar.colorTextSecondary};

      &:hover {
        background: ${cssVar.colorFillTertiary};
      }
    }
  `,
  full: css`
    height: 100%;
  `,
  /* Fullscreen chrome floats over the canvas in two corner cards instead of a
     full-width bar, so a node panned to the top edge is never hidden behind an
     opaque header strip. */
  float: css`
    position: absolute;
    z-index: 1;
    inset-block-start: 16px;

    display: flex;
    gap: 12px;
    align-items: center;

    padding-block: 8px;
    padding-inline: 14px;
    border: 1px solid ${cssVar.colorBorderSecondary};
    border-radius: ${cssVar.borderRadiusLG};

    background: ${cssVar.colorBgContainer};
    box-shadow: ${cssVar.boxShadowTertiary};
  `,
  navigation: css`
    max-width: calc(100% - 32px);
    padding-block: 8px;
    padding-inline: 12px;
    border: 1px solid ${cssVar.colorBorderSecondary};
    border-radius: ${cssVar.borderRadiusLG};

    background: ${cssVar.colorBgContainer};
    box-shadow: ${cssVar.boxShadowTertiary};
  `,
  floatRight: css`
    inset-inline-end: 16px;
  `,
  overlay: css`
    position: fixed;
    z-index: 1000;
    inset: 0;

    display: flex;
    flex-direction: row;

    background: ${cssVar.colorBgLayout};
  `,
  /* The corner cards anchor to the canvas area, not the whole overlay, so the
     portal panel opening on the right never slides under them. */
  overlayMain: css`
    position: relative;
    flex: 1;
    min-width: 0;
    height: 100%;
  `,
}));

const Graph = memo<GraphProps>(({ extra, fullscreen = false, onFullscreenChange, ...props }) => {
  const { t } = useTranslation('chat');
  const shape = useMemo(
    () => ({ edges: props.graph.edges, nodes: props.graph.nodes.map((item) => item.node) }),
    [props.graph],
  );
  // A batch is entered one stage at a time — its cold start, or one round —
  // so each stage is a scope of its own, read off the whole graph.
  const batchStageScopes = useMemo(() => buildBatchStageScopes(props.graph), [props.graph]);
  const navigation = useExplorationNavigation(
    props.graph.goal.id,
    shape,
    (id) => batchStageScopes.get(id)?.members,
  );
  const { collapsed, scopeId } = navigation;
  const scopeIds = new Set(navigation.nodes.map((node) => node.id));
  const scopedGraph: GoalGraphView = scopeId
    ? scopeGraphView(props.graph, scopeIds, navigation.edges)
    : props.graph;
  const scopeStage = scopeId ? batchStageScopes.get(scopeId) : undefined;
  const scopeBatch = scopeStage?.model;
  const stageLabel = (revision: number) =>
    revision ? t('goalBatch.round.title', { revision }) : t('goalBatch.probes.title');
  const scopeLabel = (id: string) => {
    const stage = batchStageScopes.get(id);
    return stage ? stageLabel(stage.revision) : props.graph.byId[id]?.node.title;
  };
  const openNode = useChatStore((s) => s.openGoalNode);
  const [preferredView, setView] = useState<GraphViewMode>('stage');
  const stageIsWholeMap = isStageWholeMap(props.graph);
  const view: GraphViewMode = stageIsWholeMap ? 'all' : preferredView;
  const containers = props.graph.nodes.filter((item) => isContainerKind(item.node.kind));
  const onlyBatches = containers.every((item) => item.node.kind === 'batch');
  // A batch never folds, so expand/collapse all only means something with experiments.
  const hasFoldable = !onlyBatches;
  const [hiddenKinds, setHiddenKinds] = useState<ReadonlySet<GoalGraphNodeKind>>(() => new Set());
  const [showMainline, setShowMainline] = useState(props.initialShowMainline ?? false);
  const showPortal = useChatStore(chatPortalSelectors.showPortal);
  const currentViewType = useChatStore(chatPortalSelectors.currentViewType);
  const clearPortalStack = useChatStore((s) => s.clearPortalStack);
  // Same 'goal' width scope as the page's panel, so the drill-down keeps its
  // size when it moves between the page and the fullscreen overlay.
  const { maxWidth, minWidth, updateWidth, width } = usePortalPanelWidth(currentViewType, 'goal');

  const toggleKind = useCallback((kind: GoalGraphNodeKind) => {
    setHiddenKinds((prev) => {
      const next = new Set(prev);
      if (next.has(kind)) next.delete(kind);
      else next.add(kind);
      return next;
    });
  }, []);

  const toggleMainline = useCallback(() => setShowMainline((prev) => !prev), []);

  const selectNode = (nodeId: string) => {
    if (isContainerKind(props.graph.byId[nodeId]?.node.kind ?? ('task' as const))) {
      navigation.toggle(nodeId);
    } else props.onSelect(nodeId);
  };
  const overview = containers.length > 0 && (
    <Flexbox horizontal align={'center'} gap={8} wrap={'wrap'}>
      <Text fontSize={12} type={'secondary'}>
        {t(onlyBatches ? 'goalBatch.overviewCount' : 'goalExperiment.overviewCount', {
          count: containers.length,
          nodes: props.graph.nodes.length,
        })}
      </Text>
      {hasFoldable && (
        <>
          <Button size={'small'} onClick={() => navigation.expandAll(true)}>
            {t(scopeId ? 'goalExperiment.expandScope' : 'goalExperiment.expandAll')}
          </Button>
          <Button size={'small'} onClick={() => navigation.expandAll(false)}>
            {t(scopeId ? 'goalExperiment.collapseScope' : 'goalExperiment.collapseAll')}
          </Button>
        </>
      )}
    </Flexbox>
  );
  const breadcrumbs = scopeId && (
    <Flexbox
      horizontal
      align={'center'}
      aria-label={t('goalExperiment.location')}
      gap={4}
      role={'navigation'}
      wrap={'wrap'}
    >
      <Button size={'small'} onClick={() => navigation.backTo(0)}>
        {t('goalExperiment.root')}
      </Button>
      {navigation.path.map((id, index) => (
        <Flexbox horizontal align={'center'} gap={4} key={id}>
          <ChevronRight size={14} />
          {index === navigation.path.length - 1 ? (
            <Text aria-current={'page'} fontSize={12}>
              {scopeLabel(id)}
            </Text>
          ) : (
            <Button size={'small'} onClick={() => navigation.backTo(index + 1)}>
              {scopeLabel(id)}
            </Button>
          )}
        </Flexbox>
      ))}
    </Flexbox>
  );
  const toggle = onFullscreenChange && (
    <ActionIcon
      icon={fullscreen ? X : Maximize2}
      size={'small'}
      title={fullscreen ? t('goalProcess.graph.exitFullscreen') : t('goalProcess.graph.fullscreen')}
      aria-label={
        fullscreen ? t('goalProcess.graph.exitFullscreen') : t('goalProcess.graph.fullscreen')
      }
      onClick={() => onFullscreenChange(!fullscreen)}
    />
  );
  const titleAndViews = (
    <>
      <GraphTitle />
      {containers.length === 0 && !stageIsWholeMap && (
        <Segmented
          size={'small'}
          value={view}
          options={[
            { label: t('goalProcess.graph.view.stage'), value: 'stage' },
            { label: t('goalProcess.graph.view.all'), value: 'all' },
          ]}
          onChange={(value) => setView(value as GraphViewMode)}
        />
      )}
      {/* Inline, the expand button sits with the view switch; fullscreen keeps
          its exit in the top-right corner card. */}
      {!fullscreen && toggle}
    </>
  );
  // Read against the map actually drawn — a scoped drill-down judges its own
  // cards, so the legend never promises a mainline the view decided to drop.
  const hasMainline = !!resolveMainline(scopedGraph);
  const legend = (
    <GraphLegend
      hasMainline={hasMainline}
      hiddenKinds={hiddenKinds}
      showMainline={showMainline}
      kinds={[
        'problem',
        'task',
        ...(containers.some((view) => view.node.kind === 'experiment')
          ? ['experiment' as const]
          : []),
        ...(containers.some((view) => view.node.kind === 'batch') ? ['batch' as const] : []),
        'finding',
        'decision',
      ]}
      onToggleKind={toggleKind}
      onToggleMainline={toggleMainline}
    />
  );
  if (fullscreen)
    return (
      <div className={styles.overlay}>
        <div className={styles.overlayMain}>
          <ReactFlowProvider>
            <GraphCanvas
              {...props}
              fullscreen
              className={cx(styles.canvas, styles.full)}
              collapsed={collapsed}
              graph={scopedGraph}
              hiddenKinds={hiddenKinds}
              key={scopeId ?? 'root'}
              navigationClassName={styles.navigation}
              planning={scopeId ? false : props.planning}
              refitKey={showPortal}
              scopeBatch={scopeBatch}
              showMainline={showMainline}
              view={scopeId ? 'all' : view}
              navigation={
                <Flexbox gap={8}>
                  {/* Title and view switch share one row, as in the inline header. */}
                  <Flexbox horizontal align={'center'} gap={12}>
                    {titleAndViews}
                  </Flexbox>
                  {overview}
                  {breadcrumbs}
                </Flexbox>
              }
              onEnter={navigation.enter}
              onInspect={(id) => openNode(props.graph.goal.id, id)}
              onSelect={selectNode}
            />
          </ReactFlowProvider>
          {/* Corner cards float over the canvas — the map owns the whole screen
              and panned content stays visible between them. */}
          <div className={cx(styles.float, styles.floatRight)}>
            {legend}
            {toggle}
          </div>
        </div>
        {/* The overlay covers the page's portal panel, so it carries its own:
            clicking a node keeps the same drill-down chain without leaving the
            map. The page unmounts its copy while we are fullscreen. */}
        <RightPanel
          expand={showPortal}
          maxWidth={maxWidth}
          minWidth={minWidth}
          width={width}
          onSizeChange={(size) => updateWidth(size?.width)}
          onExpandChange={(next) => {
            if (!next) clearPortalStack();
          }}
        >
          <PortalContent />
        </RightPanel>
      </div>
    );

  return (
    <Flexbox gap={4}>
      {overview}
      <Flexbox horizontal align={'center'} justify={'space-between'} paddingBlock={4} wrap={'wrap'}>
        <Flexbox horizontal align={'center'} gap={12}>
          {titleAndViews}
        </Flexbox>
        <Flexbox horizontal align={'center'} gap={12}>
          {legend}
          {extra}
        </Flexbox>
      </Flexbox>
      <ReactFlowProvider>
        <GraphCanvas
          {...props}
          className={styles.canvas}
          collapsed={collapsed}
          fullscreen={false}
          graph={scopedGraph}
          hiddenKinds={hiddenKinds}
          key={scopeId ?? 'root'}
          navigation={breadcrumbs}
          navigationClassName={styles.navigation}
          planning={scopeId ? false : props.planning}
          scopeBatch={scopeBatch}
          showMainline={showMainline}
          view={scopeId ? 'all' : view}
          onEnter={navigation.enter}
          onInspect={(id) => openNode(props.graph.goal.id, id)}
          onSelect={selectNode}
        />
      </ReactFlowProvider>
    </Flexbox>
  );
});

Graph.displayName = 'GoalExplorationGraph';

export { Graph };
