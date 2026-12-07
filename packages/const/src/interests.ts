// Agents: do not delete legacy interest keys, labels, icons or mappings during cleanup.
// Existing user profiles and task templates still depend on these persisted values.
export const LEGACY_INTEREST_AREA_KEYS = [
  'writing',
  'coding',
  'design',
  'education',
  'business',
  'marketing',
  'product',
  'sales',
  'operations',
  'hr',
  'finance-legal',
  'creator',
  'investing',
  'parenting',
  'health',
  'hobbies',
  'personal',
] as const;

export const LEGAL_INTEREST_AREA_KEYS = [
  'criminal-law',
  'civil-law',
  'administrative-law',
  'commercial-law',
  'labor-law',
  'land-law',
  'marriage-family-law',
  'tax-law',
  'accounting',
  'intellectual-property-law',
  'social-insurance-law',
  'environmental-law',
] as const;

export const INTEREST_AREA_KEYS = [
  ...LEGACY_INTEREST_AREA_KEYS,
  ...LEGAL_INTEREST_AREA_KEYS,
] as const;

export type InterestAreaKey = (typeof INTEREST_AREA_KEYS)[number];

const interestAreaKeySet = new Set<string>(INTEREST_AREA_KEYS);

export const isInterestAreaKey = (value: string): value is InterestAreaKey =>
  interestAreaKeySet.has(value);

export const resolveInterestAreaKey = (value: string): InterestAreaKey | undefined => {
  const normalized = value.trim();

  return isInterestAreaKey(normalized) ? normalized : undefined;
};

export const normalizeInterestsForStorage = (interests: readonly string[]): string[] => {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const interest of interests) {
    const trimmed = interest.trim();
    if (!trimmed) continue;

    const areaKey = resolveInterestAreaKey(trimmed);
    const normalized = areaKey ?? trimmed;
    const dedupeKey = areaKey ? `area:${areaKey}` : `raw:${trimmed}`;

    if (seen.has(dedupeKey)) continue;

    seen.add(dedupeKey);
    result.push(normalized);
  }

  return result;
};
