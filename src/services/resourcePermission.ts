import { lambdaClient, scopedLambdaClient } from '@/libs/trpc/client';

export type PermissionResourceType = 'agent' | 'agentGroup' | 'document' | 'knowledgeBase';
export type ResourceAccessLevel = 'edit' | 'use' | 'view';

export interface ResourceGeneralAccess {
  accessLevel: ResourceAccessLevel;
  canManage: boolean;
  creatorId: string;
  /** @deprecated Compatibility value returned for released clients. */
  generalAccess: 'editor' | 'viewer';
  visibility: 'private' | 'public';
}

export interface ResourceCollaborator {
  accessLevel: ResourceAccessLevel;
  /** `null` when the member's account no longer exists — the grant stays revocable. */
  user: {
    avatar: string | null;
    email: string | null;
    fullName: string | null;
    id: string;
    username: string | null;
  } | null;
  userId: string;
}

class ResourcePermissionService {
  listCollaborators = async (
    resourceType: PermissionResourceType,
    resourceId: string,
  ): Promise<ResourceCollaborator[]> => {
    return lambdaClient.resourcePermission.listCollaborators.query({ resourceId, resourceType });
  };

  addCollaborators = async (
    resourceType: PermissionResourceType,
    resourceId: string,
    userIds: string[],
    accessLevel: ResourceAccessLevel,
  ): Promise<void> => {
    await lambdaClient.resourcePermission.addCollaborators.mutate({
      accessLevel,
      resourceId,
      resourceType,
      userIds,
    });
  };

  removeCollaborator = async (
    resourceType: PermissionResourceType,
    resourceId: string,
    userId: string,
  ): Promise<void> => {
    await lambdaClient.resourcePermission.removeCollaborator.mutate({
      resourceId,
      resourceType,
      userId,
    });
  };

  getGeneralAccess = async (
    resourceType: PermissionResourceType,
    resourceId: string,
  ): Promise<ResourceGeneralAccess> => {
    return lambdaClient.resourcePermission.getGeneralAccess.query({ resourceId, resourceType });
  };

  setAccessLevel = async (
    resourceType: PermissionResourceType,
    resourceId: string,
    accessLevel: ResourceAccessLevel,
  ): Promise<ResourceGeneralAccess> => {
    return lambdaClient.resourcePermission.setGeneralAccess.mutate({
      accessLevel,
      resourceId,
      resourceType,
    });
  };
}

export const resourcePermissionService = new ResourcePermissionService();

export type PersonalResourceRef =
  | { answerId?: string; id: string; kind: 'conversation' }
  | { id: string; kind: 'document' | 'file' };

export type ConversationShareRef = Extract<PersonalResourceRef, { kind: 'conversation' }>;

export type PersonalShareAccess = 'view' | 'edit';

export const personalResourceShareService = {
  getSharing: (ref: PersonalResourceRef) =>
    scopedLambdaClient(null).personalResourceShare.getSharing.query(ref),
  grantViewer: (ref: PersonalResourceRef, email: string, accessLevel: PersonalShareAccess) =>
    scopedLambdaClient(null).personalResourceShare.grantViewer.mutate({
      ...ref,
      accessLevel,
      email,
    }),
  revokeViewer: (ref: PersonalResourceRef, viewerId: string) =>
    scopedLambdaClient(null).personalResourceShare.revokeViewer.mutate({ ...ref, viewerId }),
  setPageVisibility: (ref: PersonalResourceRef, visibility: 'private' | 'link') =>
    scopedLambdaClient(null).personalResourceShare.setPageVisibility.mutate({ ...ref, visibility }),
  setConversationVisibility: (ref: ConversationShareRef, visibility: 'private' | 'link') =>
    scopedLambdaClient(null).personalResourceShare.setConversationVisibility.mutate({
      ...ref,
      visibility,
    }),
  listReceivedConversations: () =>
    scopedLambdaClient(null).personalResourceShare.listReceivedConversations.query(),
  setViewerAccess: (ref: PersonalResourceRef, viewerId: string, accessLevel: PersonalShareAccess) =>
    scopedLambdaClient(null).personalResourceShare.setViewerAccess.mutate({
      ...ref,
      accessLevel,
      viewerId,
    }),
};

export type PersonalResourceSharing = Awaited<
  ReturnType<typeof personalResourceShareService.getSharing>
>;

export type ReceivedConversationShares = Awaited<
  ReturnType<typeof personalResourceShareService.listReceivedConversations>
>;
