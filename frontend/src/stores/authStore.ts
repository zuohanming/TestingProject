/**
 * 认证状态管理（Zustand）
 * - user: 当前登录用户信息
 * - login / register: 登录/注册后自动保存 token 并获取用户信息
 * - logout: 清除 token 重置状态
 * - fetchUser: 应用启动时从 localStorage 恢复登录态
 */
import { create } from 'zustand';
import type { User } from '../types';
import { authApi } from '../api';

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  fetchUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,

  // 登录：获取 token → 存 localStorage → 获取用户信息 → 更新状态
  login: async (username, password) => {
    const res = await authApi.login({ username, password });
    localStorage.setItem('token', res.data.access_token);
    const me = await authApi.me();
    set({ user: me.data });
  },

  // 注册：与登录流程一致，注册成功自动登录
  register: async (username, email, password) => {
    const res = await authApi.register({ username, email, password });
    localStorage.setItem('token', res.data.access_token);
    const me = await authApi.me();
    set({ user: me.data });
  },

  // 退出登录
  logout: () => {
    localStorage.removeItem('token');
    set({ user: null });
  },

  // 应用初始化时恢复登录状态（token 无效时静默失败）
  fetchUser: async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        set({ user: null, loading: false });
        return;
      }
      const res = await authApi.me();
      set({ user: res.data, loading: false });
    } catch {
      localStorage.removeItem('token');
      set({ user: null, loading: false });
    }
  },
}));
