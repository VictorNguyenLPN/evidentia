export const artifactTriggerId = (messageId: string, identifier: string) =>
  `artifact-trigger-${encodeURIComponent(JSON.stringify([messageId, identifier]))}`;
