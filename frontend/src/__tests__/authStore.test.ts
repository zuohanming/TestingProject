/** 认证 Store 单元测试 — 测试登录/注册/登出/初始化状态 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../api', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    me: vi.fn(),
  },
}));

import { useAuthStore } from '../stores/authStore';
import { authApi } from '../api';

describe('authStore', () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, loading: false });
    localStorage.clear();
    vi.clearAllMocks();
  });

  describe('fetchUser', () => {
    it('无 token 时应设置 user=null', async () => {
      await useAuthStore.getState().fetchUser();
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.loading).toBe(false);
    });

    it('有有效 token 时应获取用户信息', async () => {
      const mockUser = { id: 1, username: 'admin', role: 'admin' };
      localStorage.setItem('token', 'valid-token');
      (authApi.me as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockUser });

      await useAuthStore.getState().fetchUser();
      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(state.loading).toBe(false);
    });

    it('token 无效时应清除 token', async () => {
      localStorage.setItem('token', 'invalid-token');
      (authApi.me as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('401'));

      await useAuthStore.getState().fetchUser();
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
    });
  });

  describe('login', () => {
    it('登录成功应保存 token 并设置 user', async () => {
      const mockToken = 'jwt-token-xxx';
      const mockUser = { id: 1, username: 'admin', role: 'admin' };
      (authApi.login as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: { access_token: mockToken },
      });
      (authApi.me as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockUser });

      await useAuthStore.getState().login('admin', 'pass123');
      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(localStorage.getItem('token')).toBe(mockToken);
    });
  });

  describe('register', () => {
    it('注册成功应保存 token 并设置 user', async () => {
      const mockToken = 'jwt-token-new';
      const mockUser = { id: 2, username: 'newuser', role: 'member' };
      (authApi.register as ReturnType<typeof vi.fn>).mockResolvedValue({
        data: { access_token: mockToken },
      });
      (authApi.me as ReturnType<typeof vi.fn>).mockResolvedValue({ data: mockUser });

      await useAuthStore.getState().register('newuser', 'e@test.com', 'pass');
      const state = useAuthStore.getState();
      expect(state.user).toEqual(mockUser);
      expect(localStorage.getItem('token')).toBe(mockToken);
    });
  });

  describe('logout', () => {
    it('登出应清除 token 和 user', async () => {
      useAuthStore.setState({
        user: { id: 1, username: 'admin', role: 'admin' } as any,
      });
      localStorage.setItem('token', 'some-token');

      useAuthStore.getState().logout();
      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(localStorage.getItem('token')).toBeNull();
    });
  });
});
