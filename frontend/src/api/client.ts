/**
 * Axios 实例
 * - baseURL 指向后端 API 网关
 * - 请求拦截器：自动从 localStorage 读取 token 附加到 Authorization 头
 * - 响应拦截器：401 时清除 token 并重定向到登录页
 */
import axios from 'axios';

const client = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  timeout: 30000, // 30 秒超时
});

// 请求拦截器 — 自动附加 JWT token
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截器 — 401 未授权自动跳转登录
client.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default client;
