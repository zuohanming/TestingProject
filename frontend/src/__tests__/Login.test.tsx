/** 登录页面组件测试 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../stores/authStore', () => ({
  useAuthStore: (selector?: any) => {
    const store = { login: vi.fn(), register: vi.fn() };
    return selector ? selector(store) : store;
  },
}));

import Login from '../pages/Login';

function renderLogin() {
  return render(
    <MemoryRouter>
      <Login />
    </MemoryRouter>
  );
}

describe('Login 页面', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('应渲染页面标题', () => {
    renderLogin();
    expect(screen.getByRole('heading', { name: '自动化测试平台' })).toBeDefined();
  });

  it('应包含登录和注册 Tab', () => {
    renderLogin();
    expect(screen.getByRole('tab', { name: '用户名' })).toBeDefined();
    expect(screen.getByRole('tab', { name: '注册' })).toBeDefined();
  });

  it('应渲染输入框', () => {
    renderLogin();
    const inputs = screen.getAllByRole('textbox');
    expect(inputs.length).toBeGreaterThanOrEqual(1);
  });

  it('应渲染按钮', () => {
    renderLogin();
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(1);
  });
});
