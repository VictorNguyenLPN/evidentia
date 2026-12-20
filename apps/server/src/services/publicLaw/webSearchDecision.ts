import type { DecisionQuestions } from '@lobechat/model-runtime';

export const DECISION_TIMEOUT_MS = 8000;

export const needsWebSearchQuestion = {
  criteria: {
    false:
      'A greeting, writing, translation, math, stable general knowledge, or analysis answerable from material the user supplied. The legal library is sufficient for an ordinary Vietnamese legal question. The request contains private or confidential information that should not be submitted to web search.',
    true: 'The user asks to search, verify, or use online sources. Up-to-date facts, an exact source, a specific person or organization whose identity or affiliation needs checking, niche facts, or resolving an ambiguous public reference require external evidence. For Vietnamese law, web evidence is useful when explicitly requested or when current status or facts beyond the legal library need independent verification.',
  },
  instructions:
    'Does answering the latest request accurately require public web evidence? Decide independently of the public legal library question. Both sources can be useful, and declining the legal library does not imply declining the web. Explain the public fact that needs verification in one short sentence in the user’s language.',
  type: 'boolean',
} satisfies DecisionQuestions[string];
