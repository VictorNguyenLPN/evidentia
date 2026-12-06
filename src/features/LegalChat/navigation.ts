export const legalChatPath = ({
  projectId,
  topicId,
}: { projectId?: string | null; topicId?: string | null } = {}) => {
  const query = new URLSearchParams();
  if (projectId) query.set('project', projectId);
  if (topicId) query.set('topic', topicId);
  return query.size ? `/?${query}` : '/';
};
