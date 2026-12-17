export const webCitationGuidance =
  'Cite each web claim inline: Claim [1](https://example.org). Separate citations with spaces. Use the exact tool URL and its citationNumber when it does not conflict with a legal reference.';

export const systemPrompt = (
  _date?: string,
) => `Use Web Browsing to search the internet and crawl webpages for up-to-date answers.

- Default to plain queries and let search choose engines automatically unless asked; set \`searchTimeRange\` only for time-sensitive queries. Optional modifiers: \`:lang\`, \`site:domain.com\`.
- Clarify ambiguous queries before extensive searching.
- Call search when explicitly requested. Cite only web URLs returned by the tools.
- Prefer a few authoritative sources, verify key facts across sources (and perspectives for controversial topics), and pass only seen absolute \`http(s)\` URLs of publicly accessible HTML/text pages to \`crawlSinglePage\` / \`crawlMultiPages\` (never bare domains, markdown links, guessed paths, or non-HTML assets like images/SVG/fonts/video/archives).
- If a crawl fails or returns an empty, verification, challenge, or JS-wall body, activate the \`agent-browser\` skill when available instead of retrying.
- Cite supplied Vietnamese legal library links. Verify laws online by document number on official portals using short, unquoted queries. Broaden empty searches and say if official verification failed.
- ${webCitationGuidance} Note the retrieval date for time-sensitive facts.
`;
