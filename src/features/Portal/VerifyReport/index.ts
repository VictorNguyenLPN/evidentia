import type { PortalImpl } from '../types';
import { Body } from './Body';
import { VerifyReportHeader as Header } from './Header';
import { Title } from './Title';
import { useVerifyReportMoreMenu } from './useMoreMenu';

export const VerifyReport: PortalImpl = {
  Body,
  Header,
  Title,
  useMoreMenu: useVerifyReportMoreMenu,
};
