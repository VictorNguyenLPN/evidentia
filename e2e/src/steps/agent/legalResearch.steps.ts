import { randomBytes } from 'node:crypto';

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
          `INSERT INTO messages (id, role, content, user_id, agent_id, topic_id, created_at)
           VALUES ($1, 'user', $2, $3, $4, $5, now() - interval '1 second')`,
          [
            questionId,
            'Please cite Article 1 of the current edition.',
            TEST_USER.id,
            agentId,
            fixture.topicId,
          ],
        );
        await client.query(
          `INSERT INTO messages (id, role, content, user_id, agent_id, topic_id, search, parent_id)
         VALUES ($1, 'assistant', $2, $3, $4, $5, $6, $7)`,
          [
            fixture.messageId,
            `${answer} [1](/public-documents/${fixture.currentId})`,
            TEST_USER.id,
            agentId,
            fixture.topicId,
            {
              publicLaw: {
                references: [
                  {
                    ...source,
                    articlePath: [article],
                    documentUpdatedAt: now,
                    excerpts: [excerpt],
                    number: 1,
                  },
                ],
                sources: [source],
                status: 'found',
              },
            },
            questionId,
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
      search: { publicLaw: { references: [{ documentId: fixture.currentId }] } },
    });
  },
);

When(
  'the researcher opens that saved answer and reloads the page',
  { timeout: 120_000 },
  async function (this: CustomWorld) {
    const { topicId } = fixtureFor(this);
    const reply = this.page.getByText(answer, { exact: false }).first();
    const renderError = this.page.getByRole('alert').filter({ hasText: 'Render Error' }).first();
    const expectReply = async () => {
      await expect(reply.or(renderError).first()).toBeVisible({ timeout: 50_000 });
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

Then('its citation opens the matching provision in the reader', async function (this: CustomWorld) {
  const { currentId, messageId } = fixtureFor(this);
  const reference = this.page.locator(`#law-reference-${messageId}-1`);
  await expect(reference).toBeAttached();
  await this.page
    .getByRole('link')
    .filter({ hasText: /^\[1\]$/ })
    .click();
  await expect(reference).toHaveJSProperty('open', true);
  const href = `/public-documents/${currentId}#legal-section-0`;
  const link = reference.locator(`a[href="${href}"]`);
  await expect(link).toBeVisible();
  await link.click();
  await expect(this.page).toHaveURL(new RegExp(`/public-documents/${currentId}#legal-section-0$`));
  await expect(this.page.locator('#legal-section-0')).toContainText(excerpt);
});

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
