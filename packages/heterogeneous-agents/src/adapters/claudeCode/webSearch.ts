import { asRecord } from './profile';

export const CC_WEB_SEARCH_TOOL_NAME = 'WebSearch';

/**
 * Qoder includes the structured WebSearch response beside the model-facing
 * text block. Keep the persisted state bounded: the raw provider payload can
 * contain extra fields (for example host logos) and is not safe to store as-is.
 */
const WEB_SEARCH_MAX_RESULTS = 8;
const WEB_SEARCH_MAX_RESULT_CANDIDATES = 32;
const WEB_SEARCH_MAX_QUERY_LENGTH = 512;
const WEB_SEARCH_MAX_TITLE_LENGTH = 512;
const WEB_SEARCH_MAX_LINK_LENGTH = 2048;
const WEB_SEARCH_MAX_SNIPPET_LENGTH = 2048;
const WEB_SEARCH_MAX_HOSTNAME_LENGTH = 255;

interface SynthesizedWebSearchResult {
  hostname: string;
  link: string;
  snippet?: string;
  title?: string;
}

interface SynthesizedWebSearchPluginState {
  durationSeconds?: number;
  query?: string;
  results?: SynthesizedWebSearchResult[];
}

const normalizeBoundedString = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== 'string') return;

  const trimmed = value.trim();
  if (!trimmed) return;

  let normalized = trimmed.slice(0, maxLength);
  const finalCodeUnit = normalized.charCodeAt(normalized.length - 1);
  if (finalCodeUnit >= 0xd800 && finalCodeUnit <= 0xdbff) normalized = normalized.slice(0, -1);

  return normalized || undefined;
};

const normalizeWebSearchLink = (
  value: unknown,
): Pick<SynthesizedWebSearchResult, 'hostname' | 'link'> | undefined => {
  if (typeof value !== 'string') return;

  const link = value.trim();
  if (!link || link.length > WEB_SEARCH_MAX_LINK_LENGTH) return;

  try {
    const url = new URL(link);
    if (
      (url.protocol !== 'http:' && url.protocol !== 'https:') ||
      !url.hostname ||
      url.hostname.length > WEB_SEARCH_MAX_HOSTNAME_LENGTH
    ) {
      return;
    }

    return { hostname: url.hostname, link };
  } catch {
    return;
  }
};

/**
 * Normalize Qoder's top-level `tool_use_result` into the bounded plugin state
 * consumed by the WebSearch card. This intentionally accepts only the known
 * source fields instead of persisting the provider payload wholesale.
 */
export const synthesizeWebSearchPluginState = (
  toolUseResult: unknown,
): SynthesizedWebSearchPluginState | undefined => {
  const raw = asRecord(toolUseResult);
  if (!raw) return;

  const query = normalizeBoundedString(raw.query, WEB_SEARCH_MAX_QUERY_LENGTH);
  const durationSeconds =
    typeof raw.durationSeconds === 'number' &&
    Number.isFinite(raw.durationSeconds) &&
    raw.durationSeconds >= 0
      ? raw.durationSeconds
      : undefined;

  const rawResults = Array.isArray(raw.results) ? raw.results : undefined;
  const hasResults = rawResults !== undefined;
  const results: SynthesizedWebSearchResult[] = [];
  if (rawResults) {
    for (const value of rawResults.slice(0, WEB_SEARCH_MAX_RESULT_CANDIDATES)) {
      if (results.length >= WEB_SEARCH_MAX_RESULTS) break;

      const result = asRecord(value);
      if (!result) continue;

      const normalizedLink = normalizeWebSearchLink(result.link);
      if (!normalizedLink) continue;

      const title = normalizeBoundedString(result.title, WEB_SEARCH_MAX_TITLE_LENGTH);
      const snippet = normalizeBoundedString(result.snippet, WEB_SEARCH_MAX_SNIPPET_LENGTH);

      results.push({
        ...normalizedLink,
        ...(snippet ? { snippet } : {}),
        ...(title ? { title } : {}),
      });
    }
  }

  if (!query && durationSeconds === undefined && !hasResults) return;

  return {
    ...(durationSeconds === undefined ? {} : { durationSeconds }),
    ...(query ? { query } : {}),
    ...(hasResults ? { results } : {}),
  };
};
