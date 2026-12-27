import type { PublicLawProcessingStep, PublicLawSearch } from '@lobechat/types';

type ProcessingStep =
  PublicLawProcessingStep | { kind: 'result'; status: PublicLawSearch['status'] };

export const getPublicLawProcessingSteps = (search: PublicLawSearch) => {
  const steps: ProcessingStep[] = [...(search.processingSteps ?? [])];
  const first = steps[0];
  // Older turns only recorded retrieval. A successful initial exact lookup bypassed Decision.
  if (
    !steps.some(({ kind }) => kind === 'decision') &&
    !(first?.kind === 'exact' && first.status === 'found') &&
    (search.status !== 'unavailable' || search.decisionExplanation || first)
  ) {
    steps.unshift({ kind: 'decision', status: 'found' });
  }

  const last = steps.at(-1);
  const needsResult =
    search.status === 'found' ? last?.kind !== 'selected' : last?.status !== search.status;
  if (search.status !== 'skipped' && needsResult) {
    steps.push({ kind: 'result', status: search.status });
  }
  return steps;
};

export const getRetrievalDocuments = (step: PublicLawProcessingStep, search: PublicLawSearch) => {
  if (step.documents?.length) return step.documents;
  // Older logs link a step to passages. Only include documents matched to its own candidates.
  if (!step.candidates?.length) return [];
  const chunks = new Map<string, { documentId: string; title: string }>();
  for (const candidate of search.processingCandidates ?? [])
    chunks.set(candidate.chunkId, candidate);
  for (const reference of search.references ?? []) {
    if (reference.chunkId) chunks.set(reference.chunkId, reference);
  }
  const documents = new Map<string, { documentId: string; title: string }>();
  for (const { chunkId } of step.candidates) {
    const document = chunks.get(chunkId);
    if (document && !documents.has(document.documentId))
      documents.set(document.documentId, document);
  }
  return [...documents.values()];
};

export const getPublicLawDecisionKey = (search: PublicLawSearch) => {
  if (search.attachmentAssessment === 'sufficient') return 'publicLawSearch.attachmentSufficient';
  const web =
    search.webDecision?.selected ??
    (search.webActivity && search.webActivity.status !== 'declined');
  if (search.attachmentAssessment === 'insufficient') {
    if (search.status === 'skipped')
      return web ? 'publicLawSearch.attachmentWeb' : 'publicLawSearch.attachmentMissing';
    return web ? 'publicLawSearch.attachmentBoth' : 'publicLawSearch.attachmentLibrary';
  }
  if (web)
    return search.status === 'skipped'
      ? 'publicLawSearch.webSelected'
      : 'publicLawSearch.searchBoth';
  if (search.status === 'skipped' && search.webDecision?.selected === false)
    return 'publicLawSearch.skipBoth';
  return search.status === 'skipped' ? 'publicLawSearch.skipped' : 'publicLawSearch.searchLibrary';
};

export const getPublicLawActivityKey = (search: PublicLawSearch) => {
  if (
    search.attachmentAssessment &&
    search.status === 'skipped' &&
    !search.webActivity &&
    !search.webDecision?.selected
  )
    return 'publicLawSearch.activityAttachment';
  if (search.webActivity && search.webActivity.status !== 'declined') {
    return search.status === 'skipped'
      ? 'publicLawSearch.activityWeb'
      : 'publicLawSearch.activityMixed';
  }
  if (search.processingSteps?.some(({ kind }) => kind === 'graph'))
    return 'publicLawSearch.activityGraph';
  if (
    search.status === 'skipped' ||
    (search.processingSteps?.[0]?.kind === 'decision' &&
      search.processingSteps[0].status !== 'found')
  )
    return 'publicLawSearch.activityDecision';
  return 'publicLawSearch.activity';
};
