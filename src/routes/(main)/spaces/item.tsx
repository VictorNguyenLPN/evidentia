import { useParams } from 'react-router';

import { ManagedDocument } from '@/features/ResourceLibraries/ManagedDocument';
import { usePermission } from '@/hooks/usePermission';

export default function SpacesItem() {
  const { id } = useParams();
  const { allowed } = usePermission('edit_own_content');
  return id ? <ManagedDocument canEdit={allowed} id={id} key={id} /> : null;
}
