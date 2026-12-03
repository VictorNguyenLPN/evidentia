import { redisService } from '@/server/services/redis';

import { AGENT_SIGNAL_DEFAULTS, AGENT_SIGNAL_KEYS } from '../../../constants';
import type {
  AgentSignalRuntimeBackendStore,
  RuntimeCompletionInput,
  RuntimeFailureInput,
  RuntimeNextHop,
  RuntimePendingClaim,
  RuntimeWaypoint,
} from '../../../runtime/backend/types';
import { parseJsonField } from './shared';

/**
 * Compare-and-set retries for waypoint hash transitions.
 *
 * The runtime only needs a lightweight guard against stale `claim` / `complete` / `fail`
 * writes here. If contention remains after these retries, the caller can try again later.
 */
const WAYPOINT_MUTATION_MAX_RETRIES = 5;

const parseWaypointEvents = (entries: string[]): RuntimeWaypoint['events'] => {
  return entries.map((entry) => JSON.parse(entry) as RuntimeWaypoint['events'][number]);
};

const toWaypoint = (
  scopeKey: string,
  value: Record<string, string> | undefined,
  eventEntries: string[],
): RuntimeWaypoint => {
  if (!value && eventEntries.length === 0) {
    return {
      events: [],
      scopeKey,
    };
  }

  return {
    events: parseWaypointEvents(eventEntries),
    nextHop: parseJsonField<NonNullable<RuntimeWaypoint['nextHop']>>(value?.nextHop),
    pending: parseJsonField<RuntimePendingClaim>(value?.pending),
    scopeKey: value?.scopeKey ?? scopeKey,
    terminal: parseJsonField<NonNullable<RuntimeWaypoint['terminal']>>(value?.terminal),
  };
};

const getWaypointKey = (scopeKey: string) => AGENT_SIGNAL_KEYS.waypoint(scopeKey);
const getWaypointEventsKey = (scopeKey: string) => AGENT_SIGNAL_KEYS.waypointEvents(scopeKey);

const readWaypointRecord = async (scopeKey: string) => {
  const raw = await redisService.agentSignalStore.readWaypointRaw(
    getWaypointKey(scopeKey),
    getWaypointEventsKey(scopeKey),
  );
  if (!raw) {
    return {
      events: [],
      scopeKey,
    };
  }

  return toWaypoint(scopeKey, raw.hash, raw.eventEntries);
};

const findNextPendingSource = (waypoint: RuntimeWaypoint) => {
  if (waypoint.pending) {
    return waypoint.pending.source;
  }

  if (!waypoint.terminal) {
    return waypoint.events[0];
  }

  const terminalIndex = waypoint.events.findIndex(
    (event) => event.sourceId === waypoint.terminal?.sourceId,
  );

  if (terminalIndex === -1) {
    return waypoint.events[0];
  }

  return waypoint.events[terminalIndex + 1];
};

/** Appends one source to the durable waypoint for a scope. */
export const append = async (scopeKey: string, source: RuntimePendingClaim['source']) => {
  await redisService.agentSignalStore.appendWaypointEvent(
    getWaypointKey(scopeKey),
    getWaypointEventsKey(scopeKey),
    scopeKey,
    JSON.stringify(source),
    AGENT_SIGNAL_DEFAULTS.runtimeWaypointTtlSeconds,
  );
};

/** Claims the next unprocessed source for one scope. */
export const claim = async (scopeKey: string): Promise<RuntimePendingClaim | null> => {
  const waypointKey = getWaypointKey(scopeKey);
  const waypointEventsKey = getWaypointEventsKey(scopeKey);

  return redisService.agentSignalStore.runWaypointCas<RuntimePendingClaim | null>(
    {
      actionName: 'claim',
      maxRetries: WAYPOINT_MUTATION_MAX_RETRIES,
      scopeKey,
      watchKeys: [waypointKey, waypointEventsKey],
    },
    async (reader) => {
      const [hash, eventEntries] = await Promise.all([
        reader.readHash(waypointKey),
        reader.lrange(waypointEventsKey, 0, -1),
      ]);
      const waypoint = toWaypoint(scopeKey, hash, eventEntries);
      const source = findNextPendingSource(waypoint);

      if (!source) {
        return { done: true, value: null };
      }

      const pending: RuntimePendingClaim = {
        scopeKey,
        source,
        status: 'pending',
      };
      return {
        commit: {
          hset: { pending: JSON.stringify(pending), scopeKey },
          ttlSeconds: AGENT_SIGNAL_DEFAULTS.runtimeWaypointTtlSeconds,
          waypointEventsKey,
          waypointKey,
        },
        done: false,
        value: pending,
      };
    },
  );
};

/** Marks one claimed source as completed. */
export const complete = async (input: RuntimeCompletionInput) => {
  const waypointKey = getWaypointKey(input.scopeKey);
  const waypointEventsKey = getWaypointEventsKey(input.scopeKey);

  await redisService.agentSignalStore.runWaypointCas<void>(
    {
      actionName: 'complete',
      maxRetries: WAYPOINT_MUTATION_MAX_RETRIES,
      scopeKey: input.scopeKey,
      watchKeys: [waypointKey],
    },
    async (reader) => {
      const hash = await reader.readHash(waypointKey);
      const pending = parseJsonField<RuntimePendingClaim>(hash?.pending);

      if (pending?.source.sourceId !== input.sourceId) {
        return { done: true, value: undefined };
      }

      return {
        commit: {
          hdelField: 'pending',
          hset: {
            scopeKey: input.scopeKey,
            terminal: JSON.stringify({
              completedAt: input.completedAt,
              sourceId: input.sourceId,
              status: 'completed',
            }),
          },
          ttlSeconds: AGENT_SIGNAL_DEFAULTS.runtimeWaypointTtlSeconds,
          waypointEventsKey,
          waypointKey,
        },
        done: false,
        value: undefined,
      };
    },
  );
};

/** Marks one claimed source as failed. */
export const fail = async (input: RuntimeFailureInput) => {
  const waypointKey = getWaypointKey(input.scopeKey);
  const waypointEventsKey = getWaypointEventsKey(input.scopeKey);

  await redisService.agentSignalStore.runWaypointCas<void>(
    {
      actionName: 'fail',
      maxRetries: WAYPOINT_MUTATION_MAX_RETRIES,
      scopeKey: input.scopeKey,
      watchKeys: [waypointKey],
    },
    async (reader) => {
      const hash = await reader.readHash(waypointKey);
      const pending = parseJsonField<RuntimePendingClaim>(hash?.pending);

      if (pending?.source.sourceId !== input.sourceId) {
        return { done: true, value: undefined };
      }

      return {
        commit: {
          hdelField: 'pending',
          hset: {
            scopeKey: input.scopeKey,
            terminal: JSON.stringify({
              error: input.error,
              failedAt: input.failedAt,
              sourceId: input.sourceId,
              status: 'failed',
            }),
          },
          ttlSeconds: AGENT_SIGNAL_DEFAULTS.runtimeWaypointTtlSeconds,
          waypointEventsKey,
          waypointKey,
        },
        done: false,
        value: undefined,
      };
    },
  );
};

/** Loads the durable waypoint snapshot for one scope. */
export const load = async (scopeKey: string): Promise<RuntimeWaypoint> => {
  return readWaypointRecord(scopeKey);
};

/** Persists the next workflow-driven wake-up for one scope. */
export const schedule = async (input: RuntimeNextHop) => {
  await redisService.agentSignalStore.scheduleWaypointNextHop(
    getWaypointKey(input.scopeKey),
    getWaypointEventsKey(input.scopeKey),
    input.scopeKey,
    JSON.stringify(input),
    AGENT_SIGNAL_DEFAULTS.runtimeWaypointTtlSeconds,
  );
};

/** Redis-backed waypoint store used by workflow-backed runtime adapters. */
export const redisRuntimeWaypointStore: AgentSignalRuntimeBackendStore = {
  append,
  claim,
  complete,
  fail,
  load,
  schedule,
};
