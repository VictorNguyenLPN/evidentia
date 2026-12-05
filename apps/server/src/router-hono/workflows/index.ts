import { Hono } from 'hono';

import { app as agentEvalRunApp } from './agent-eval-run';
import { app as agentSignalApp } from './agent-signal';
import { app as expertiseHistoryApp } from './expertise-history';
import { app as expertiseRejectionApp } from './expertise-rejection';
import { app as goalApp } from './goal';
import { inboundWebhookWorkflowApp } from './inbound-webhook';
import { app as memoryUserMemoryApp } from './memory-user-memory';
import { workflowAuth } from './middlewares/qstashAuth';
import { app as onboardingTaskRecommendationApp } from './onboarding-task-recommendation';
import { app as onboardingUnderstandingApp } from './onboarding-understanding';
import { app as taskApp } from './task';
import { app as topicAutoSummaryApp } from './topic-auto-summary';
import { app as trashApp } from './trash';
import { app as verifyApp } from './verify';
import { app as widgetApp } from './widget';

const app = new Hono().basePath('/api/workflows');
const disableExcludedWorkflows = process.env.DISABLE_EXCLUDED_WORKFLOWS === '1';

app.use('*', workflowAuth());

app.route('/agent-eval-run', agentEvalRunApp);
app.route('/memory-user-memory', memoryUserMemoryApp);
app.route('/task', taskApp);
app.route('/topic-auto-summary', topicAutoSummaryApp);
app.route('/trash', trashApp);
app.route('/verify', verifyApp);

if (!disableExcludedWorkflows) {
  app.route('/agent-signal', agentSignalApp);
  app.route('/expertise-history', expertiseHistoryApp);
  app.route('/expertise-rejection', expertiseRejectionApp);
  app.route('/goal', goalApp);
  app.route('/inbound-webhook', inboundWebhookWorkflowApp);
  app.route('/onboarding/understanding', onboardingUnderstandingApp);
  app.route('/onboarding/task-recommendations', onboardingTaskRecommendationApp);
  app.route('/widget', widgetApp);
}

export { app };
