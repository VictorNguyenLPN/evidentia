import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { AdminSidebar } from './Sidebar';

vi.mock('@/features/HomeSidebar/Header/SidebarBrand', () => ({ SidebarBrand: () => null }));
vi.mock('react-i18next', async (importOriginal) => {
  const { default: common } = await import('../../../locales/vi-VN/common.json');
  const { default: setting } = await import('../../../locales/vi-VN/setting.json');
  const labels: Record<string, string> = { ...common, ...setting };
  return {
    ...(await importOriginal<object>()),
    useTranslation: () => ({ t: (key: string) => labels[key] ?? key }),
  };
});

describe('AdminSidebar', () => {
  it('searches collapsed groups with unaccented text and restores their visibility on clear', () => {
    render(
      <MemoryRouter initialEntries={['/provider/openai']}>
        <AdminSidebar showSections />
      </MemoryRouter>,
    );

    const nav = within(screen.getByRole('navigation', { name: 'Quản trị' }));
    const search = nav.getByRole('textbox', { name: 'Tìm kiếm cài đặt...' });
    const models = { name: 'Mô hình AI' };
    const system = { name: 'Hệ thống' };
    const provider = { name: 'Nhà cung cấp' };

    expect(nav.getByRole('link', provider)).toHaveAttribute('aria-current', 'page');
    fireEvent.click(nav.getByRole('button', models));
    expect(nav.getByRole('button', models)).toHaveAttribute('aria-expanded', 'false');
    expect(nav.getByRole('button', system)).toHaveAttribute('aria-expanded', 'true');

    fireEvent.change(search, { target: { value: 'NHA CUNG CAP' } });
    expect(nav.getAllByRole('link')).toEqual([nav.getByRole('link', provider)]);
    expect(nav.getByRole('link', provider)).toHaveAttribute('href', '/provider');

    fireEvent.change(search, { target: { value: 'abcxyz' } });
    expect(nav.getByRole('status')).toBeVisible();
    expect(nav.queryByRole('link')).toBeNull();

    fireEvent.change(search, { target: { value: '' } });
    expect(nav.getByRole('button', models)).toHaveAttribute('aria-expanded', 'false');
    expect(nav.getByRole('button', system)).toHaveAttribute('aria-expanded', 'true');
  });
});
