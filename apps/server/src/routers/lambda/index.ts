import { lazy } from '@trpc/server';

import { publicProcedure, router } from '@/libs/trpc/lambda';

// Lambda shares one HTTP entry point. Load each namespace on demand so boot
// requests do not initialize the dependencies of unrelated features.
export const lambdaRouter = router({
  mcpElicitation: lazy(() => import('./mcpElicitation').then((m) => m.mcpElicitationRouter)),
  acceptance: lazy(() => import('./acceptance').then((m) => m.acceptanceRouter)),
  acceptanceComment: lazy(() =>
    import('./acceptanceComment').then((m) => m.acceptanceCommentRouter),
  ),
  admin: lazy(() => import('./admin').then((m) => m.adminRouter)),
  agent: lazy(() => import('./agent').then((m) => m.agentRouter)),
  agentAccount: lazy(() => import('./agentAccount').then((m) => m.agentAccountRouter)),
  agentBotProvider: lazy(() => import('./agentBotProvider').then((m) => m.agentBotProviderRouter)),
  agentBotWake: lazy(() => import('./agentBotWake').then((m) => m.agentBotWakeRouter)),
  agentNotify: lazy(() => import('./agentNotify').then((m) => m.agentNotifyRouter)),
  botMessage: lazy(() => import('./botMessage').then((m) => m.botMessageRouter)),
  agentDocument: lazy(() => import('./agentDocument').then((m) => m.agentDocumentRouter)),
  agentEval: lazy(() => import('./agentEval').then((m) => m.agentEvalRouter)),
  agentEvalExternal: lazy(() =>
    import('./agentEvalExternal').then((m) => m.agentEvalExternalRouter),
  ),
  agentLabel: lazy(() => import('./agentLabel').then((m) => m.agentLabelRouter)),
  agentSkills: lazy(() => import('./agentSkills').then((m) => m.agentSkillsRouter)),
  environment: lazy(() => import('./environment').then((m) => m.environmentRouter)),
  personalResourceShare: lazy(() =>
    import('./personalResourceShare').then((m) => m.personalResourceShareRouter),
  ),
  favorite: lazy(() => import('./favorite').then((m) => m.favoriteRouter)),
  sandboxStorage: lazy(() => import('./sandboxStorage').then((m) => m.sandboxStorageRouter)),
  agentTrace: lazy(() => import('./agentTrace').then((m) => m.agentTraceRouter)),
  expertise: lazy(() => import('./expertise').then((m) => m.expertiseRouter)),
  agentRunBoard: lazy(() => import('./agentRunBoard').then((m) => m.agentRunBoardRouter)),
  agentSignal: lazy(() => import('./agentSignal').then((m) => m.agentSignalRouter)),
  agentSteerQueue: lazy(() => import('./agentSteerQueue').then((m) => m.agentSteerQueueRouter)),
  a2ui: lazy(() => import('./a2ui').then((m) => m.a2uiRouter)),
  artboard: lazy(() => import('./artboard').then((m) => m.artboardRouter)),
  canvas: lazy(() => import('./canvas').then((m) => m.canvasRouter)),
  changelog: lazy(() => import('./changelog').then((m) => m.changelogRouter)),
  channel: lazy(() => import('./channel').then((m) => m.channelRouter)),
  contact: lazy(() =>
    import('@/business/server/lambda-routers/contact').then((m) => m.contactRouter),
  ),
  brief: lazy(() => import('./brief').then((m) => m.briefRouter)),
  aiAgent: lazy(() => import('./aiAgent').then((m) => m.aiAgentRouter)),
  aiChat: lazy(() => import('./aiChat').then((m) => m.aiChatRouter)),
  aiModel: lazy(() => import('./aiModel').then((m) => m.aiModelRouter)),
  agentAvailability: lazy(() =>
    import('./agentAvailability').then((m) => m.agentAvailabilityRouter),
  ),
  agentQuota: lazy(() => import('./agentQuota').then((m) => m.agentQuotaRouter)),
  agentShare: lazy(() => import('./agentShare').then((m) => m.agentShareRouter)),
  aiProvider: lazy(() => import('./aiProvider').then((m) => m.aiProviderRouter)),
  apiKey: lazy(() => import('./apiKey').then((m) => m.apiKeyRouter)),
  asr: lazy(() => import('./asr').then((m) => m.asrRouter)),
  auth: lazy(() => import('./auth').then((m) => m.authRouter)),
  tts: lazy(() => import('./tts').then((m) => m.ttsRouter)),
  chunk: lazy(() => import('./chunk').then((m) => m.chunkRouter)),
  comfyui: lazy(() => import('./comfyui').then((m) => m.comfyuiRouter)),
  config: lazy(() => import('./config').then((m) => m.configRouter)),
  connector: lazy(() => import('./connector').then((m) => m.connectorRouter)),
  dashboard: lazy(() => import('./dashboard').then((m) => m.dashboardRouter)),
  device: lazy(() => import('./device').then((m) => m.deviceRouter)),
  deviceMetric: lazy(() => import('./deviceMetric').then((m) => m.deviceMetricRouter)),
  document: lazy(() => import('./document').then((m) => m.documentRouter)),
  documentComment: lazy(() => import('./documentComment').then((m) => m.documentCommentRouter)),
  documentLike: lazy(() => import('./documentLike').then((m) => m.documentLikeRouter)),
  exporter: lazy(() => import('./exporter').then((m) => m.exporterRouter)),
  file: lazy(() => import('./file').then((m) => m.fileRouter)),
  followUpAction: lazy(() => import('./followUpAction').then((m) => m.followUpActionRouter)),
  generation: lazy(() => import('./generation').then((m) => m.generationRouter)),
  generationBatch: lazy(() => import('./generationBatch').then((m) => m.generationBatchRouter)),
  generationTopic: lazy(() => import('./generationTopic').then((m) => m.generationTopicRouter)),
  goal: lazy(() => import('./goal').then((m) => m.goalRouter)),
  goalShare: lazy(() => import('./goalShare').then((m) => m.goalShareRouter)),
  group: lazy(() => import('./agentGroup').then((m) => m.agentGroupRouter)),
  healthcheck: publicProcedure.query(() => "i'm live!"),
  home: lazy(() => import('./home').then((m) => m.homeRouter)),
  image: lazy(() => import('./image').then((m) => m.imageRouter)),
  inboundWebhook: lazy(() => import('./inboundWebhook').then((m) => m.inboundWebhookRouter)),
  importer: lazy(() => import('./importer').then((m) => m.importerRouter)),
  composio: lazy(() => import('./composio').then((m) => m.composioRouter)),

  klavis: lazy(() => import('./klavis').then((m) => m.klavisRouter)),
  knowledge: lazy(() => import('./knowledge').then((m) => m.knowledgeRouter)),
  knowledgeBase: lazy(() => import('./knowledgeBase').then((m) => m.knowledgeBaseRouter)),
  legalDocument: lazy(() => import('./legalDocument').then((m) => m.legalDocumentRouter)),
  linear: lazy(() => import('./linear').then((m) => m.linearRouter)),
  llmGenerationTracing: lazy(() =>
    import('./llmGenerationTracing').then((m) => m.llmGenerationTracingRouter),
  ),
  market: lazy(() => import('./market').then((m) => m.marketRouter)),
  meeting: lazy(() => import('./meeting').then((m) => m.meetingRouter)),
  message: lazy(() => import('./message').then((m) => m.messageRouter)),
  messenger: lazy(() => import('./messenger').then((m) => m.messengerRouter)),
  metric: lazy(() => import('./metric').then((m) => m.metricRouter)),
  music: lazy(() => import('./music').then((m) => m.musicRouter)),
  notebook: lazy(() => import('./notebook').then((m) => m.notebookRouter)),
  notification: lazy(() => import('./notification').then((m) => m.notificationRouter)),
  oauthApp: lazy(() => import('./oauthApp').then((m) => m.oauthAppRouter)),
  oauthDeviceFlow: lazy(() => import('./oauthDeviceFlow').then((m) => m.oauthDeviceFlowRouter)),
  plugin: lazy(() => import('./plugin').then((m) => m.pluginRouter)),
  project: lazy(() => import('./project').then((m) => m.projectRouter)),
  projectReview: lazy(() => import('./projectReview').then((m) => m.projectReviewRouter)),
  projectWorkingDirectory: lazy(() =>
    import('./projectWorkingDirectory').then((m) => m.projectWorkingDirectoryRouter),
  ),
  pushToken: lazy(() => import('./pushToken').then((m) => m.pushTokenRouter)),
  ragEval: lazy(() => import('./ragEval').then((m) => m.ragEvalRouter)),
  recent: lazy(() => import('./recent').then((m) => m.recentRouter)),
  resourcePermission: lazy(() =>
    import('./resourcePermission').then((m) => m.resourcePermissionRouter),
  ),
  resourceTransferRequest: lazy(() =>
    import('./resourceTransferRequest').then((m) => m.resourceTransferRequestRouter),
  ),
  search: lazy(() => import('./search').then((m) => m.searchRouter)),
  scm: lazy(() => import('./scm').then((m) => m.scmRouter)),
  session: lazy(() => import('./session').then((m) => m.sessionRouter)),
  sessionGroup: lazy(() => import('./sessionGroup').then((m) => m.sessionGroupRouter)),
  share: lazy(() => import('./share').then((m) => m.shareRouter)),
  shareChat: lazy(() => import('./shareChat').then((m) => m.shareChatRouter)),
  task: lazy(() => import('./task').then((m) => m.taskRouter)),
  taskLabel: lazy(() => import('./taskLabel').then((m) => m.taskLabelRouter)),
  thread: lazy(() => import('./thread').then((m) => m.threadRouter)),
  topic: lazy(() => import('./topic').then((m) => m.topicRouter)),
  trash: lazy(() => import('./trash').then((m) => m.trashRouter)),
  topicComment: lazy(() => import('./topicComment').then((m) => m.topicCommentRouter)),
  upload: lazy(() => import('./upload').then((m) => m.uploadRouter)),
  usage: lazy(() => import('./usage').then((m) => m.usageRouter)),
  user: lazy(() => import('./user').then((m) => m.userRouter)),
  userMemories: lazy(() => import('./userMemories').then((m) => m.userMemoriesRouter)),
  userMemory: lazy(() => import('./userMemory').then((m) => m.userMemoryRouter)),
  userSkill: lazy(() => import('./userSkill').then((m) => m.userSkillRouter)),
  verify: lazy(() => import('./verify').then((m) => m.verifyRouter)),
  video: lazy(() => import('./video').then((m) => m.videoRouter)),
  webBrowsing: lazy(() => import('./webBrowsing').then((m) => m.webBrowsingRouter)),
  widget: lazy(() => import('./widget').then((m) => m.widgetRouter)),
  work: lazy(() => import('./work').then((m) => m.workRouter)),
  workspace: lazy(() =>
    import('@/business/server/lambda-routers/workspace').then((m) => m.workspaceRouter),
  ),
  workspaceAuditLog: lazy(() =>
    import('@/business/server/lambda-routers/workspaceAuditLog').then(
      (m) => m.workspaceAuditLogRouter,
    ),
  ),
  workspaceCreds: lazy(() =>
    import('@/business/server/lambda-routers/workspaceCreds').then((m) => m.workspaceCredsRouter),
  ),
  workspaceCredits: lazy(() =>
    import('@/business/server/lambda-routers/workspaceCredits').then(
      (m) => m.workspaceCreditsRouter,
    ),
  ),
  workspaceData: lazy(() =>
    import('@/business/server/lambda-routers/workspaceData').then((m) => m.workspaceDataRouter),
  ),
  workspaceMember: lazy(() =>
    import('@/business/server/lambda-routers/workspaceMember').then((m) => m.workspaceMemberRouter),
  ),
  workspaceTeam: lazy(() =>
    import('@/business/server/lambda-routers/workspaceTeam').then((m) => m.workspaceTeamRouter),
  ),
  workspaceUsage: lazy(() =>
    import('@/business/server/lambda-routers/workspaceUsage').then((m) => m.workspaceUsageRouter),
  ),
  workspaceUserSettings: lazy(() =>
    import('./workspaceUserSettings').then((m) => m.workspaceUserSettingsRouter),
  ),
  accountDeletion: lazy(() =>
    import('@/business/server/lambda-routers/accountDeletion').then((m) => m.accountDeletionRouter),
  ),
  artifactShare: lazy(() =>
    import('@/business/server/lambda-routers/artifactShare').then((m) => m.artifactShareRouter),
  ),
  fileShare: lazy(() =>
    import('@/business/server/lambda-routers/fileShare').then((m) => m.fileShareRouter),
  ),
  pageShare: lazy(() =>
    import('@/business/server/lambda-routers/pageShare').then((m) => m.pageShareRouter),
  ),
  referral: lazy(() =>
    import('@/business/server/lambda-routers/referral').then((m) => m.referralRouter),
  ),
  spend: lazy(() => import('@/business/server/lambda-routers/spend').then((m) => m.spendRouter)),
  storageOverage: lazy(() =>
    import('@/business/server/lambda-routers/storageOverage').then((m) => m.storageOverageRouter),
  ),
  subscription: lazy(() =>
    import('@/business/server/lambda-routers/subscription').then((m) => m.subscriptionRouter),
  ),
  taskTemplate: lazy(() =>
    import('@/business/server/lambda-routers/taskTemplate').then((m) => m.taskTemplateRouter),
  ),
  topUp: lazy(() => import('@/business/server/lambda-routers/topUp').then((m) => m.topUpRouter)),
  waitlist: lazy(() =>
    import('@/business/server/lambda-routers/waitlist').then((m) => m.waitlistRouter),
  ),
});

export type LambdaRouter = typeof lambdaRouter;
