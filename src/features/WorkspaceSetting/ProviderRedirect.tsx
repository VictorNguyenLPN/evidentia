import { Navigate, useParams } from 'react-router';

export const WorkspaceProviderRedirect = () => {
  const { workspaceSlug } = useParams();
  return (
    <Navigate
      replace
      to={workspaceSlug ? `/${workspaceSlug}/settings/service-model` : '/settings/service-model'}
    />
  );
};
