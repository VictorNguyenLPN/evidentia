import type { ToolProjector } from '../types';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/**
 * Build a projector for a search whose card lists its hits and whose chip
 * counts them.
 *
 * Two tools share this shape exactly — `lobe-web-browsing/search` with
 * `results`, `lobe-knowledge-base/searchKnowledgeBase` with `fileResults` — and
 * in both the hit list IS the state. Nothing smaller can be kept for the card,
 * because the card renders all of it; what makes them projectable is WHEN. The
 * card mounts with the row's expansion, while the collapsed chip needs one
 * number: how many hits came back, and whether any did.
 *
 * So the hits go and their count is pinned as `resultCount`. The chip reads
 * that, falling back to the array for payloads stored before this existed.
 * `resultCount` is pinned rather than recomputed because the array it came from
 * is exactly what got dropped — and it must survive an empty result, which is
 * why the chip distinguishes "0 hits" from "not settled yet".
 */
const createSearchResultProjector = (...listKeys: string[]): ToolProjector => {
  const dropped = new Set(listKeys);

  return ({ pluginState }) => {
    if (!isRecord(pluginState)) return { content: null, storedPayloadNeededBy: 'render' };

    const hits = listKeys.map((k) => pluginState[k]).find(Array.isArray);
    const rest = Object.fromEntries(
      Object.entries(pluginState).filter(([key]) => !dropped.has(key)),
    );

    return {
      content: null,
      pluginState: { ...rest, ...(hits && { resultCount: hits.length }) },
      storedPayloadNeededBy: 'render',
    };
  };
};

const projectWebSearchResults = createSearchResultProjector('results');

/** Preserve links for answer references when the search card is collapsed. */
export const webSearchProjector: ToolProjector = (input) => {
  const projected = projectWebSearchResults(input);
  const state = input.pluginState;
  if (
    !projected ||
    !isRecord(projected.pluginState) ||
    !isRecord(state) ||
    !Array.isArray(state.results)
  )
    return projected;

  const results = state.results.filter(
    (result) => isRecord(result) && typeof result.url === 'string',
  );
  const excerpts = new Map(
    results.map(({ content, url }) => [
      url,
      typeof content === 'string' ? content.slice(0, 300) : undefined,
    ]),
  );
  const sources = Array.isArray(state.referenceSources) ? state.referenceSources : results;
  const referenceSources = sources
    .filter(isRecord)
    .map(({ citationNumber, excerpt, title, url }) => ({
      ...(typeof citationNumber === 'number' && { citationNumber }),
      excerpt: typeof excerpt === 'string' ? excerpt : excerpts.get(url),
      title,
      url,
    }));
  return referenceSources.length
    ? { ...projected, pluginState: { ...projected.pluginState, referenceSources } }
    : projected;
};

/**
 * `lobe-knowledge-base/searchKnowledgeBase`. Three parallel hit lists, one of
 * which (`fileResults`) is what the chip counts; `chunks` and `documents` are
 * the same matches in other shapes and are equally card-only.
 */
export const searchKnowledgeBaseProjector = createSearchResultProjector(
  'fileResults',
  'chunks',
  'documents',
);
