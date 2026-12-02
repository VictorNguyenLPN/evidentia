import { type PortalImpl } from '../types';
import Body from './Body';
import Title from './Title';
import { useNotebookMoreMenu } from './useMoreMenu';

export const Notebook: PortalImpl = {
  Body,
  Title,
  useMoreMenu: useNotebookMoreMenu,
};
