import { randomBytes } from 'node:crypto';
import path from 'node:path';

import { After, Given, Then, When } from '@cucumber/cucumber';
import { expect, request } from '@playwright/test';
import pg from 'pg';

import { TEST_USER } from '../../support/seedTestUser';
import type { CustomWorld } from '../../support/world';

interface ResearchFixture {
  currentId: string;
  messageId: string;
  priorId: string;
  topicId: string;
}

const fixtures = new WeakMap<CustomWorld, ResearchFixture>();
const fileFixtures = new WeakMap<CustomWorld, { fileId: string; shareId: string }>();
const article = 'Điều 1. Phạm vi điều chỉnh';
const excerpt = 'Nội dung phiên bản hiện hành của văn bản thử nghiệm.';
const candidatePreview = 'Đoạn ứng viên chỉ xuất hiện trong kết quả BM25.';
const answer = 'The current edition supplies the rule in Article 1.';

const fixtureFor = (world: CustomWorld) => {
  const fixture = fixtures.get(world);
  if (!fixture) throw new Error('Missing legal research fixture');
  return fixture;
};

const withFixtureDatabase = async (run: (client: pg.Client) => Promise<void>) => {
  if (!process.env.DATABASE_URL) throw new Error('Legal research fixtures require an E2E database');
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await run(client);
  } finally {
    await client.end();
  }
};

Given(
  'a saved answer citing the current edition of a fixture law',
  { timeout: 90_000 },
  async function (this: CustomWorld) {
    const inbox = await this.page.request.get('/trpc/lambda/agent.getBuiltinAgent', {
      params: { input: JSON.stringify({ json: { slug: 'inbox' } }) },
    });
    expect(inbox.ok()).toBe(true);
    const {
      result: {
        data: {
          json: { id: agentId },
        },
      },
    } = (await inbox.json()) as { result: { data: { json: { id: string } } } };
    expect(agentId).toBeTruthy();
    const suffix = randomBytes(6).toString('hex');
    const fixture = {
      currentId: `e2e-law-current-${suffix}`,
      messageId: `msg_e2e_law_${suffix}`,
      priorId: `e2e-law-prior-${suffix}`,
      topicId: `tpc_e2e_law_${suffix}`,
    };
    fixtures.set(this, fixture);
    await withFixtureDatabase(async (client) => {
      await client.query('BEGIN');
      try {
        const title = 'Văn bản thử nghiệm về phạm vi điều chỉnh';
        const body = (text: string) => ({
          preamble: [],
          sections: [{ children: [], heading: article, paragraphs: [text] }],
        });
        const now = new Date().toISOString();
        const source = { documentId: fixture.currentId, identity: '2/2026/E2E', title };
        const keywordCandidates = Array.from({ length: 6 }, (_, index) => ({
          chunkId: `keyword-only-${index + 1}`,
          documentId: fixture.priorId,
          hierarchyPath: [title, 'Điều 1', `Khoản ${index + 1}`],
          identity: '1/2025/E2E',
          preview: index === 5 ? candidatePreview : `Đoạn ứng viên ${index + 1}.`,
          title: `Văn bản ứng viên ${index + 1}`,
        }));
        await client.query(
          `INSERT INTO legal_documents
           (id, title, identity, effect_status, source_url, source_sha256, body, metadata, warning_count, updated_at)
         VALUES ($1, $3, '1/2025/E2E', 'Superseded', $4, $5, $6, '{}', 0, $8),
                ($2, $3, '2/2026/E2E', 'In force', $9, $10, $7, '{}', 0, $8)`,
          [
            fixture.priorId,
            fixture.currentId,
            title,
            'https://example.invalid/prior',
            'a'.repeat(64),
            body('Nội dung của phiên bản cũ.'),
            body(excerpt),
            now,
            'https://example.invalid/current',
            'b'.repeat(64),
          ],
        );
        await client.query(
          'INSERT INTO topics (id, title, agent_id, user_id) VALUES ($1, $2, $3, $4)',
          [fixture.topicId, 'Legal citation persistence', agentId, TEST_USER.id],
        );
        const questionId = `${fixture.messageId}_question`;
        await client.query(
          `INSERT INTO messages (id, role, content, user_id, agent_id, topic_id, metadata, created_at)
           VALUES ($1, 'user', $2, $3, $4, $5, $6, now() - interval '1 second')`,
          [
            questionId,
            'Compare my contract with Article 1 of the current edition.',
            TEST_USER.id,
            agentId,
            fixture.topicId,
            {
              contextSelections: [
                {
                  content: 'Payment is due within 30 days.',
                  id: 'spaces:contract',
                  source: 'text',
                  title: 'Contract',
                },
              ],
            },
          ],
        );
        await client.query(
          `INSERT INTO messages (id, role, content, user_id, agent_id, topic_id, search, parent_id, reasoning)
         VALUES ($1, 'assistant', $2, $3, $4, $5, $6, $7, $8)`,
          [
            fixture.messageId,
            `${answer} [1](#attachment-1) [2](/public-documents/${fixture.currentId})`,
            TEST_USER.id,
            agentId,
            fixture.topicId,
            {
              citations: [
                {
                  title: 'Official publication record',
                  url: 'https://example.invalid/publication',
                },
              ],
              publicLaw: {
                amendmentLookup: {
                  changes: [
                    {
                      affectedDocumentId: fixture.priorId,
                      affectedIdentity: '1/2025/E2E',
                      affectedProvision: 'Khoản 2, Điều 1',
                      amendingDocument: { ...source, sourceUrl: 'https://example.invalid/current' },
                      effectiveFrom: '2026-07-01',
                      referenceNumber: 2,
                      relationLabel: 'Sửa đổi, bổ sung',
                    },
                    {
                      affectedDocumentId: fixture.priorId,
                      affectedIdentity: '1/2025/E2E',
                      affectedProvision: 'Khoản 3, Điều 1',
                      amendingDocument: { ...source, sourceUrl: 'https://example.invalid/current' },
                      effectiveFrom: '2026-07-01',
                      referenceNumber: 2,
                      relationLabel: 'Bổ sung',
                    },
                  ],
                  status: 'found',
                },
                attachmentAssessment: 'insufficient',
                processingCandidates: keywordCandidates,
                processingSteps: [
                  {
                    kind: 'attachment',
                    status: 'found',
                    count: 1,
                    documents: [{ documentId: 'spaces:contract', title: 'Contract' }],
                  },
                  { kind: 'decision', status: 'found' },
                  {
                    candidates: [{ chunkId: 'selected-chunk', score: 0.82 }],
                    kind: 'dense',
                    status: 'found',
                  },
                  {
                    candidates: keywordCandidates.map(({ chunkId }, index) => ({
                      chunkId,
                      score: 8 - index,
                    })),
                    kind: 'bm25',
                    status: 'found',
                  },
                  {
                    candidates: [{ chunkId: 'selected-chunk', score: 0.016 }],
                    kind: 'hybrid',
                    status: 'found',
                  },
                  { kind: 'graph', status: 'found' },
                  { kind: 'selected', status: 'found' },
                ],
                references: [
                  {
                    attachment: { endLine: 1, index: 1, startLine: 1 },
                    documentId: 'spaces:contract',
                    excerpts: ['Payment is due within 30 days.'],
                    identity: '',
                    number: 1,
                    title: 'Contract',
                  },
                  {
                    ...source,
                    articlePath: [article],
                    chunkId: 'selected-chunk',
                    documentUpdatedAt: now,
                    excerpts: [excerpt],
                    number: 2,
                  },
                ],
                sources: [source],
                status: 'found',
                webActivity: {
                  choice: 'once',
                  query: 'Publication record',
                  sources: [
                    {
                      title: 'Official publication record',
                      url: 'https://example.invalid/publication',
                    },
                    { title: 'Amendment history', url: 'https://example.invalid/history' },
                  ],
                  status: 'found',
                },
              },
            },
            questionId,
            { content: 'Comparing the cited provision with the publication record.' },
          ],
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    });
    const transcript = await this.page.request.get('/trpc/lambda/message.getMessagesByCursor', {
      params: { input: JSON.stringify({ json: { agentId, topicId: fixture.topicId } }) },
      timeout: 45_000,
    });
    await expect(transcript).toBeOK();
    const { result } = (await transcript.json()) as {
      result: { data: { json: { messages: { id: string }[] } } };
    };
    const savedReply = result.data.json.messages.find(({ id }) => id === fixture.messageId);
    expect(savedReply).toMatchObject({
      search: {
        publicLaw: {
          processingSteps: [
            { kind: 'attachment' },
            { kind: 'decision' },
            { kind: 'dense' },
            { kind: 'bm25' },
            { kind: 'hybrid' },
            { kind: 'graph' },
            { kind: 'selected' },
          ],
          references: [{ documentId: 'spaces:contract' }, { documentId: fixture.currentId }],
        },
      },
    });
  },
);

When(
  'the researcher opens that saved answer and reloads the page',
  { timeout: 190_000 },
  async function (this: CustomWorld) {
    const { topicId } = fixtureFor(this);
    const reply = this.page.getByText(answer, { exact: false }).first();
    const renderError = this.page.getByRole('alert').filter({ hasText: 'Render Error' }).first();
    const expectReply = async () => {
      await expect(reply.or(renderError).first()).toBeVisible({ timeout: 85_000 });
      if (await renderError.isVisible()) {
        throw new Error(
          [
            ...this.testContext.jsErrors.map(({ message }) => message),
            ...this.testContext.consoleErrors,
          ].join('\n') || (await renderError.innerText()),
        );
      }
    };
    await this.page.goto(`/?chat=${topicId}`, { waitUntil: 'commit' });
    await expectReply();
    await this.page.reload({ waitUntil: 'commit' });
    await expectReply();
  },
);

Then('the processing details show each legal lookup step', async function (this: CustomWorld) {
  const fold = this.page.getByRole('button', {
    name: /^Searched legal documents and the web/,
  });
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
  await fold.click();
  const trace = this.page.getByRole('status').filter({ hasText: 'Selected legal excerpts' });
  await expect(trace).toContainText(/Decision.*Dense.*BM25.*Hybrid.*Graph.*Evidence/s);
  const attachment = trace.locator('summary').filter({ hasText: 'Attachments' });
  await expect(attachment).toContainText('Passages (1)');
  await attachment.click();
  await expect(trace.getByText('Contract', { exact: true })).toBeVisible();
  await attachment.click();
  const decision = trace.getByText('Decision', { exact: true });
  await expect(decision).toBeVisible();
  await expect(trace.locator('summary').filter({ hasText: 'Decision' })).toHaveCount(0);
  const bm25 = trace.locator('summary').filter({ hasText: 'BM25' });
  await expect(bm25).toContainText('Documents found (1)');
  const title = trace.getByText('Văn bản ứng viên 1', { exact: true });
  await expect(title).toBeHidden();
  await bm25.click();
  await expect(title).toBeVisible();
  await expect(trace.getByRole('listitem')).toHaveCount(1);
  await bm25.click();
  await expect(title).toBeHidden();
  await bm25.focus();
  await this.page.keyboard.press('Enter');
  await expect(title).toBeVisible();
  const graph = trace.locator('summary').filter({ hasText: 'Graph' });
  await expect(graph).toContainText('Direct amendment links found (2)');
  await graph.click();
  const relations = graph.locator('..');
  await expect(relations.getByText('2/2026/E2E', { exact: true })).toHaveCount(1);
  await expect(relations.getByText('1/2025/E2E', { exact: true })).toHaveCount(1);
  await expect(relations).toContainText(
    /2\/2026\/E2E.*1\/2025\/E2E.*Sửa đổi, bổ sung.*Khoản 2, Điều 1.*Bổ sung.*Khoản 3, Điều 1/s,
  );
  await expect(relations.getByText('Khoản 2, Điều 1')).toBeVisible();
  await bm25.click();
  await expect(trace).toContainText('Selected legal excerpts (1)');
  await expect(trace.getByText('More evidence needed · Legal library and web')).toBeVisible();
  const web = trace.locator('summary').filter({ hasText: 'Web search' });
  await expect(web).toHaveCount(1);
  await expect(web).toContainText('Publication record');
  await web.click();
  await expect(trace.getByText('Official publication record')).toBeVisible();
  await expect(trace.getByText('Amendment history')).toBeVisible();
  await expect(web.locator('..').locator('ul > li')).toHaveCount(2);
  await expect(web.locator('..')).not.toContainText('example.invalid');
  await expect(trace).not.toContainText('Web search was allowed');
  await expect(trace.getByRole('link')).toHaveCount(2);
  await expect(this.page.getByText('Web search', { exact: true })).toHaveCount(1);
  const reasoning = this.page.getByRole('button', { name: /^Reasoning/ });
  await expect(reasoning).toBeVisible();
  await reasoning.click();
  await expect(
    this.page.getByText('Comparing the cited provision with the publication record.'),
  ).toBeVisible();
  await reasoning.click();
  await expect(trace).not.toContainText(/publicLawSearch\.|Effective 2026-07-01|Score/);
  await expect(trace.getByText(candidatePreview)).toHaveCount(0);
  await expect(trace.getByText(excerpt, { exact: true })).toHaveCount(0);
  await expect(this.page.getByText(answer, { exact: false }).first()).toBeVisible();

  const capture = process.env.E2E_PROCESSING_CAPTURE;
  if (capture) {
    const captureActivity = async (name: string) => {
      await trace.evaluate((element) => element.scrollIntoView({ block: 'center' }));
      const header = await fold.boundingBox();
      const body = await trace.boundingBox();
      if (!header || !body) throw new Error('Missing activity panel');
      await this.page.screenshot({
        clip: {
          x: header.x,
          y: header.y,
          width: body.x + body.width - header.x,
          height: body.y + body.height - header.y,
        },
        path: path.join(capture, name),
      });
    };
    await graph.click();
    await bm25.click();
    await captureActivity('processing-desktop.png');
    const viewport = this.page.viewportSize();
    await this.page.setViewportSize({ height: 850, width: 420 });
    await this.page.emulateMedia({ colorScheme: 'dark' });
    await expect(this.page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(trace.getByText('Amendment history')).toBeVisible();
    await expect(web.locator('..').locator('ul > li')).toHaveCount(2);
    await expect(web.locator('..')).not.toContainText('example.invalid');
    expect(await trace.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
      true,
    );
    await captureActivity('processing-narrow-dark.png');
    if (viewport) await this.page.setViewportSize(viewport);
    await this.page.emulateMedia({ colorScheme: null });
  }
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'false');
});

Then(
  'its citation opens the matching provision in the reader',
  { timeout: 90_000 },
  async function (this: CustomWorld) {
    const { currentId, messageId } = fixtureFor(this);
    const attachment = this.page.locator(`#law-reference-${messageId}-1`);
    await this.page
      .getByRole('link')
      .filter({ hasText: /^\[1\]$/ })
      .click();
    await expect(attachment).toHaveJSProperty('open', true);
    await expect(attachment).toContainText('Payment is due within 30 days.');
    await expect(attachment.getByRole('link')).toHaveCount(0);
    const reference = this.page.locator(`#law-reference-${messageId}-2`);
    await expect(reference).toBeAttached();
    await this.page
      .getByRole('link')
      .filter({ hasText: /^\[2\]$/ })
      .click();
    await expect(reference).toHaveJSProperty('open', true);
    const href = `/public-documents/${currentId}#legal-section-0`;
    const link = reference.locator(`a[href="${href}"]`);
    await expect(link).toBeVisible();
    await link.click();
    await expect(this.page).toHaveURL(
      new RegExp(`/public-documents/${currentId}#legal-section-0$`),
    );
    await expect(this.page.locator('#legal-section-0')).toContainText(excerpt, { timeout: 20_000 });
  },
);

Given('a revoked file link in the legal research fixture', async function (this: CustomWorld) {
  const suffix = randomBytes(6).toString('hex');
  const fileId = `file_e2e_research_${suffix}`;
  const shareId = `e2e-research-${suffix}`;
  fileFixtures.set(this, { fileId, shareId });
  await withFixtureDatabase(async (client) => {
    await client.query(
      "INSERT INTO files (id, user_id, file_type, name, size, url) VALUES ($1, $2, 'application/pdf', 'Preview fixture', 1, 'fixtures/private.pdf')",
      [fileId, TEST_USER.id],
    );
    await client.query(
      "INSERT INTO file_shares (id, file_id, user_id, visibility) VALUES ($1, $2, $3, 'link')",
      [shareId, fileId, TEST_USER.id],
    );
    await client.query("UPDATE file_shares SET visibility = 'private' WHERE id = $1", [shareId]);
  });
});

Then(
  'an anonymous reader receives a not found response from its download link',
  async function (this: CustomWorld) {
    const fixture = fileFixtures.get(this);
    if (!fixture) throw new Error('Missing file fixture');
    const visitor = await request.newContext({ baseURL: this.baseUrl });
    try {
      const response = await visitor.get(`/share/file/${fixture.shareId}/download`);
      expect(response.status()).toBe(404);
    } finally {
      await visitor.dispose();
    }
  },
);

After({ tags: '@legal-research' }, async function (this: CustomWorld) {
  const fixture = fixtures.get(this);
  const file = fileFixtures.get(this);
  if (!fixture && !file) return;
  fixtures.delete(this);
  fileFixtures.delete(this);
  await withFixtureDatabase(async (client) => {
    if (fixture) {
      await client.query('DELETE FROM topics WHERE id = $1 AND user_id = $2', [
        fixture.topicId,
        TEST_USER.id,
      ]);
      await client.query('DELETE FROM legal_documents WHERE id = ANY($1)', [
        [fixture.priorId, fixture.currentId],
      ]);
    }
    if (file)
      await client.query('DELETE FROM files WHERE id = $1 AND user_id = $2', [
        file.fileId,
        TEST_USER.id,
      ]);
  });
});
