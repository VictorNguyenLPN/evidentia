import { FileLinkElement as FileLink } from './FileLink';
import { GoalTurnElement as GoalTurn } from './GoalTurn';
import { ImageSearchRefElement as ImageSearchRef } from './ImageSearchRef';
import { LinkElement as Link } from './Link';
import { LobeAgentsElement as LobeAgents } from './LobeAgents';
import { AntArtifactElement as LobeArtifact } from './LobeArtifact';
import { LobeThinkingElement as LobeThinking } from './LobeThinking';
import { LocalFileElement as LocalFile } from './LocalFile';
import { LocalFileLinkElement as LocalFileLink } from './LocalFileLink';
import { McpEventElement as McpEvent } from './McpEvent';
import { Mention } from './Mention';
import { ReferDocument } from './ReferDocument';
import { ReferTopic } from './ReferTopic';
import { ScmEventElement as ScmEvent } from './ScmEvent';
import { Skill } from './Skill';
import { TaskElement as Task } from './Task';
import { ThinkingElement as Thinking } from './Thinking';
import { Tool } from './Tool';
import { type MarkdownElement } from './types';
import { UserFeedbackElement as UserFeedback } from './UserFeedback';
import { WebhookEventElement as WebhookEvent } from './WebhookEvent';

export type { MarkdownElement } from './types';

export const markdownElements: MarkdownElement[] = [
  Thinking,
  LobeArtifact,
  LobeThinking,
  LocalFile,
  Mention,
  ReferTopic,
  ReferDocument,
  Skill,
  Tool,
  Task,
  ScmEvent,
  McpEvent,
  WebhookEvent,
  GoalTurn,
  UserFeedback,
  ImageSearchRef,
  LobeAgents,
  LocalFileLink,
  FileLink,
  Link,
];
