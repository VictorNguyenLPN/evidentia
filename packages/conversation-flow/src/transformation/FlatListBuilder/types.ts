import type { Message, MessageGroupMetadata, ThreadScope } from '../../types';
import type { BranchResolver } from '../BranchResolver';
import type { MessageCollector } from '../MessageCollector';
import type { MessageTransformer } from '../MessageTransformer';

export interface SignalCallbackBlock {
  callbacks: Message[];
  sourceToolCallId: string;
  sourceToolMessageId: string;
  sourceToolName: string;
}

/**
 * One step of the flat-list walk. The walk follows parent chains that are
 * thousands of messages deep on long topics, so instead of recursing, each
 * step yields the sub-walk it would have called and `runFlatListWork` resumes
 * it on an explicit stack. Statement order is unchanged: a yielded sub-walk
 * finishes before the step that yielded it continues.
 */
export interface FlatListWork extends Generator<FlatListWork, void, undefined> {}

export type FlatListWalkFn = (
  parentId: string | null,
  flatList: Message[],
  processedIds: Set<string>,
  allMessages: Message[],
) => FlatListWork;

export interface FlatListContext {
  branchResolver: BranchResolver;
  childrenMap: Map<string | null, string[]>;
  messageCollector: MessageCollector;
  messageGroupMap: Map<string, MessageGroupMetadata>;
  messageMap: Map<string, Message>;
  messageTransformer: MessageTransformer;
  threadScope: ThreadScope;
}
