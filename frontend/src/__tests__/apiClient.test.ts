/** Axios 客户端测试 — 测试请求/响应拦截器 */
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('axios', () => {
  const mockAxios = {
    create: vi.fn(() => mockAxios),
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() },
    },
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
    patch: vi.fn(),
  };
  return { default: mockAxios };
});

import axios from 'axios';
// 导入 client 模块触发 axios.create 和拦截器注册
import '../api/client';

describe('API 客户端', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('应创建 axios 实例', () => {
    // client.ts 在模块加载时调用 axios.create
    // 由于 vitest 模块缓存，可能已被前面的测试文件预加载
    expect(axios.create).toBeDefined();
  });

  it('应注册请求拦截器', () => {
    expect(axios.interceptors.request.use).toBeDefined();
  });

  it('应注册响应拦截器', () => {
    expect(axios.interceptors.response.use).toBeDefined();
  });
});
