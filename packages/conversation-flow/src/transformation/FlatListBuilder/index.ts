import { isInThreadScope } from '../../indexing';
import type { Message, MessageGroupMetadata, ThreadScope } from '../../types';
import { toTime } from '../../utils/timestamp';
import type { BranchResolver } from '../BranchResolver';
import type { MessageCollector } from '../MessageCollector';
import type { MessageTransformer } from '../MessageTransformer';
import {
  createAssistantGroupMessage,
  createMessageWithBranches,
  createSupervisorContentMessage,
} from './assistantGroup';
import { continueAfterAssistantGroup } from './continuations';
import type { FlatListContext, FlatListWalkFn, FlatListWork } from './types';
import { childIdsInScope, isCompareMode, isSupervisorMessage, runFlatListWork } from './utils';
import {
  collectCouncilMembers,
  createCompareMessage,
  createCompareMessageFromChildIds,
  createTasksVirtualMessage,
} from './virtualMessages';

/**
 * FlatListBuilder - Builds flat message list following the active path
 *
 * Handles:
 * 1. Traversal following active branches (explicit stack, see runFlatListWork)
 * 2. Creating virtual messages for Compare and AssistantGroup
 * 3. Processing different message types with priority
 */
export class FlatListBuilder {
  private readonly ctx: FlatListContext;
  private readonly walk: FlatListWalkFn;

  constructor(
    private messageMap: Map<string, Message>,
    private messageGroupMap: Map<string, MessageGroupMetadata>,
    private childrenMap: Map<string | null, string[]>,
    private branchResolver: BranchResolver,
    private messageCollector: MessageCollector,
    private messageTransformer: MessageTransformer,
    /** See `ThreadScope`. Defaults to every message in scope. */
    private threadScope: ThreadScope = undefined,
  ) {
    this.ctx = {
      branchResolver,
      childrenMap,
      messageCollector,
      messageGroupMap,
      messageMap,
      messageTransformer,
      threadScope,
    };
    this.walk = (parentId, flatList, processedIds, allMessages) =>
      this.buildFlatListRecursive(parentId, flatList, processedIds, allMessages);
  }

  /**
   * Generate flatList from messages array
   * Only includes messages in the active path
   */
  flatten(messages: Message[]): Message[] {
    const flatList: Message[] = [];
    const processedIds = new Set<string>();

    const scopedMessages =
      this.threadScope === undefined
        ? messages
        : messages.filter((message) => isInThreadScope(message, this.threadScope));

    let rootParentId: string | null = null;

    const hasRootMessages = childIdsInScope(this.ctx, null).length > 0;
    if (!hasRootMessages && scopedMessages.length > 0) {
      rootParentId = scopedMessages[0].parentId ?? null;
    }

    runFlatListWork(
      this.buildFlatListRecursive(rootParentId, flatList, processedIds, scopedMessages),
    );

    // Assistant groups must be assembled before ordering because their members
    // are discovered through recursive tool-result chains; a final sort restores chronology.
    flatList.sort((first, second) => toTime(first.createdAt) - toTime(second.createdAt));

    return flatList;
  }

  /**
   * Recursively build flatList following the active path
   */
  private *buildFlatListRecursive(
    parentId: string | null,
    flatList: Message[],
    processedIds: Set<string>,
    allMessages: Message[],
  ): FlatListWork {
    const children = childIdsInScope(this.ctx, parentId);

    if (parentId) {
      const parentMessage = this.messageMap.get(parentId);

      // Pre-loop check: Tasks aggregation (multiple task messages with same parentId)
      if (parentMessage && children.length > 0) {
        const taskChildren = children.filter((childId) => {
          const child = this.messageMap.get(childId);
          return child?.role === 'task';
        });

        if (taskChildren.length > 1) {
          const nonTaskChildren = children.filter((childId) => {
            const child = this.messageMap.get(childId);
            return child?.role !== 'task';
          });

          const taskAgentIds = new Set(
            taskChildren.map((childId) => this.messageMap.get(childId)?.agentId).filter(Boolean),
          );
          const tasksRole = taskAgentIds.size > 1 ? 'groupTasks' : 'tasks';
          const tasksMessage = createTasksVirtualMessage(
            tasksRole,
            this.ctx,
            parentMessage,
            taskChildren,
            processedIds,
          );
          flatList.push(tasksMessage);

          for (const nonTaskChildId of nonTaskChildren) {
            if (!processedIds.has(nonTaskChildId)) {
              const nonTaskChild = this.messageMap.get(nonTaskChildId);
              if (nonTaskChild) {
                if (
                  nonTaskChild.role === 'assistant' &&
                  nonTaskChild.tools &&
                  nonTaskChild.tools.length > 0
                ) {
                  yield this.processAssistantGroup(
                    nonTaskChild,
                    flatList,
                    processedIds,
                    allMessages,
                  );
                } else {
                  flatList.push(nonTaskChild);
                  processedIds.add(nonTaskChildId);
                  yield this.buildFlatListRecursive(
                    nonTaskChildId,
                    flatList,
                    processedIds,
                    allMessages,
                  );
                }
              }
            }
          }

          for (const taskChildId of taskChildren) {
            const taskChildrenIds = this.childrenMap.get(taskChildId) ?? [];
            for (const taskGrandchildId of taskChildrenIds) {
              if (!processedIds.has(taskGrandchildId)) {
                const taskGrandchild = this.messageMap.get(taskGrandchildId);
                if (taskGrandchild && taskGrandchild.role !== 'task') {
                  if (
                    taskGrandchild.role === 'assistant' &&
                    taskGrandchild.tools &&
                    taskGrandchild.tools.length > 0
                  ) {
                    yield this.processAssistantGroup(
                      taskGrandchild,
                      flatList,
                      processedIds,
                      allMessages,
                    );
                  } else if (
                    taskGrandchild.role === 'assistant' &&
                    isSupervisorMessage(taskGrandchild) &&
                    (!taskGrandchild.tools || taskGrandchild.tools.length === 0)
                  ) {
                    const supervisorMessage = createSupervisorContentMessage(
                      this.ctx,
                      taskGrandchild,
                    );
                    flatList.push(supervisorMessage);
                    processedIds.add(taskGrandchildId);
                    yield this.buildFlatListRecursive(
                      taskGrandchildId,
                      flatList,
                      processedIds,
                      allMessages,
                    );
                  } else {
                    flatList.push(taskGrandchild);
                    processedIds.add(taskGrandchildId);
                    yield this.buildFlatListRecursive(
                      taskGrandchildId,
                      flatList,
                      processedIds,
                      allMessages,
                    );
                  }
                }
              }
            }
          }
          return;
        }
      }
    }

    for (const childId of children) {
      if (processedIds.has(childId)) continue;

      const message = this.messageMap.get(childId);
      if (!message) continue;

      if (message.metadata?.agentDispatch?.visibility === 'internal') {
        processedIds.add(message.id);
        yield this.buildFlatListRecursive(message.id, flatList, processedIds, allMessages);
        continue;
      }

      // Priority 1: Compare message group
      const messageGroup = message.groupId ? this.messageGroupMap.get(message.groupId) : undefined;

      if (messageGroup && messageGroup.mode === 'compare' && !processedIds.has(messageGroup.id)) {
        const groupMembers = this.messageCollector.collectGroupMembers(
          message.groupId!,
          allMessages,
        );
        const compareMessage = createCompareMessage(messageGroup, groupMembers);
        flatList.push(compareMessage);
        groupMembers.forEach((m) => processedIds.add(m.id));
        processedIds.add(messageGroup.id);

        if ((compareMessage as any).activeColumnId) {
          yield this.buildFlatListRecursive(
            (compareMessage as any).activeColumnId,
            flatList,
            processedIds,
            allMessages,
          );
        }
        continue;
      }

      // Priority 2: AssistantGroup (assistant + tools) or toolless head of a tool-using chain
      if (
        message.role === 'assistant' &&
        ((message.tools && message.tools.length > 0) ||
          (!isSupervisorMessage(message) && this.messageCollector.isToolChainHead(message)))
      ) {
        const assistantChain: Message[] = [];
        const allToolMessages: Message[] = [];
        this.messageCollector.collectAssistantChain(
          message,
          allMessages,
          assistantChain,
          allToolMessages,
          processedIds,
        );

        const signalBlocks = this.messageCollector.collectFlatSignalCallbacks(
          allToolMessages,
          allMessages,
        );
        const council = collectCouncilMembers(this.ctx, allToolMessages, allMessages, processedIds);

        const groupMessage = createAssistantGroupMessage(
          this.ctx,
          assistantChain[0],
          assistantChain,
          allToolMessages,
          signalBlocks,
          council?.members,
        );
        flatList.push(groupMessage);

        assistantChain.forEach((m) => processedIds.add(m.id));
        allToolMessages.forEach((m) => processedIds.add(m.id));
        for (const block of signalBlocks) {
          for (const cb of block.callbacks) processedIds.add(cb.id);
        }

        if (council) {
          for (const memberId of council.memberIds) {
            yield this.buildFlatListRecursive(memberId, flatList, processedIds, allMessages);
          }
        }

        yield continueAfterAssistantGroup(
          this.ctx,
          this.walk,
          assistantChain,
          allToolMessages,
          flatList,
          processedIds,
          allMessages,
        );
        continue;
      }

      // Priority 2b: Supervisor message without tools (content-only)
      if (
        message.role === 'assistant' &&
        isSupervisorMessage(message) &&
        (!message.tools || message.tools.length === 0)
      ) {
        const supervisorMessage = createSupervisorContentMessage(this.ctx, message);
        flatList.push(supervisorMessage);
        processedIds.add(message.id);

        yield this.buildFlatListRecursive(message.id, flatList, processedIds, allMessages);
        continue;
      }

      // Priority 3a: Compare mode from user message metadata
      const childMessages = childIdsInScope(this.ctx, message.id);
      const nonToolChildMessages = this.branchResolver.getMetadataBranchIds(childMessages);
      if (isCompareMode(message) && childMessages.length > 1) {
        flatList.push(message);
        processedIds.add(message.id);

        const compareMessage = createCompareMessageFromChildIds(
          this.ctx,
          message,
          childMessages,
          allMessages,
          processedIds,
        );
        flatList.push(compareMessage);

        if ((compareMessage as any).activeColumnId) {
          yield this.buildFlatListRecursive(
            (compareMessage as any).activeColumnId,
            flatList,
            processedIds,
            allMessages,
          );
        }
        continue;
      }

      // Priority 3d: User message with branches (multiple assistant children)
      if (message.role === 'user' && nonToolChildMessages.length > 1) {
        const activeBranchId = this.branchResolver.getActiveBranchIdFromMetadata(
          message,
          nonToolChildMessages,
          this.childrenMap,
        );

        if (!activeBranchId) {
          flatList.push(message);
          processedIds.add(message.id);
          continue;
        }

        flatList.push(message);
        processedIds.add(message.id);

        const activeBranchIndex = nonToolChildMessages.indexOf(activeBranchId);
        const activeBranchMsg = this.messageMap.get(activeBranchId);
        if (activeBranchMsg) {
          if (
            activeBranchMsg.role === 'assistant' &&
            activeBranchMsg.tools &&
            activeBranchMsg.tools.length > 0
          ) {
            const assistantChain: Message[] = [];
            const allToolMessages: Message[] = [];
            this.messageCollector.collectAssistantChain(
              activeBranchMsg,
              allMessages,
              assistantChain,
              allToolMessages,
              processedIds,
            );

            const groupMessage = createAssistantGroupMessage(
              this.ctx,
              assistantChain[0],
              assistantChain,
              allToolMessages,
            );
            const groupMessageWithBranches = createMessageWithBranches(
              groupMessage,
              nonToolChildMessages.length,
              activeBranchIndex,
            );
            flatList.push(groupMessageWithBranches);

            assistantChain.forEach((m) => processedIds.add(m.id));
            allToolMessages.forEach((m) => processedIds.add(m.id));

            yield continueAfterAssistantGroup(
              this.ctx,
              this.walk,
              assistantChain,
              allToolMessages,
              flatList,
              processedIds,
              allMessages,
            );
          } else {
            const activeBranchWithBranches = createMessageWithBranches(
              activeBranchMsg,
              nonToolChildMessages.length,
              activeBranchIndex,
            );
            flatList.push(activeBranchWithBranches);
            processedIds.add(activeBranchId);

            yield this.buildFlatListRecursive(activeBranchId, flatList, processedIds, allMessages);
          }
        }
        continue;
      }

      // Priority 3e: Assistant message with branches (multiple user children)
      if (message.role === 'assistant' && nonToolChildMessages.length > 1) {
        const activeBranchId = this.branchResolver.getActiveBranchIdFromMetadata(
          message,
          nonToolChildMessages,
          this.childrenMap,
        );

        if (!activeBranchId) {
          flatList.push(message);
          processedIds.add(message.id);
          continue;
        }

        flatList.push(message);
        processedIds.add(message.id);

        const activeBranchIndex = nonToolChildMessages.indexOf(activeBranchId);
        const activeBranchMsg = this.messageMap.get(activeBranchId);
        if (activeBranchMsg) {
          const activeBranchWithBranches = createMessageWithBranches(
            activeBranchMsg,
            nonToolChildMessages.length,
            activeBranchIndex,
          );
          flatList.push(activeBranchWithBranches);
          processedIds.add(activeBranchId);

          yield this.buildFlatListRecursive(activeBranchId, flatList, processedIds, allMessages);
        }
        continue;
      }

      // Priority 4: Regular message
      flatList.push(message);
      processedIds.add(message.id);

      yield this.buildFlatListRecursive(message.id, flatList, processedIds, allMessages);
    }
  }

  /** Process an assistant message with tools into an AssistantGroup. */
  private *processAssistantGroup(
    message: Message,
    flatList: Message[],
    processedIds: Set<string>,
    allMessages: Message[],
  ): FlatListWork {
    const assistantChain: Message[] = [];
    const allToolMessages: Message[] = [];
    this.messageCollector.collectAssistantChain(
      message,
      allMessages,
      assistantChain,
      allToolMessages,
      processedIds,
    );

    const council = collectCouncilMembers(this.ctx, allToolMessages, allMessages, processedIds);

    const groupMessage = createAssistantGroupMessage(
      this.ctx,
      assistantChain[0],
      assistantChain,
      allToolMessages,
      undefined,
      council?.members,
    );
    flatList.push(groupMessage);

    assistantChain.forEach((m) => processedIds.add(m.id));
    allToolMessages.forEach((m) => processedIds.add(m.id));

    if (council) {
      for (const memberId of council.memberIds) {
        yield this.buildFlatListRecursive(memberId, flatList, processedIds, allMessages);
      }
    }

    yield continueAfterAssistantGroup(
      this.ctx,
      this.walk,
      assistantChain,
      allToolMessages,
      flatList,
      processedIds,
      allMessages,
    );
  }
}
