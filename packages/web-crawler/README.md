# @lobechat/web-crawler

Extract the main content of a page as Markdown. This private workspace package supports direct fetching and optional Jina, Search1API, and Browserless providers. [Crawler](src/crawler.ts)

## Add a site rule

1. Open [`urlRules.ts`](src/urlRules.ts) and match the narrowest URL pattern you need.
2. Specify a URL rewrite, preferred crawler, or Readability option only when the default does not fit the site.
3. Add a representative URL to the [rule tests](src/urlRules.test.ts).

For example, a rule for an article's printable URL can use `urlPattern: 'https://example.com/articles/(.*)'` with `urlTransform: 'https://example.com/print/$1'`. Keep the normal extraction path for other URLs.
