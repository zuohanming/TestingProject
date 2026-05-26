/**
 * 应用根组件
 * - ConfigProvider 全局主题 + 中文国际化
 * - BrowserRouter 路由容器
 * - AuthGuard 登录守卫：未登录重定向到 /login
 * - MainLayout 包裹所有认证后页面（侧边栏 + 顶栏 + 内容区）
 */
import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { App as AntApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { useAuthStore } from './stores/authStore';
import MainLayout from './components/Layout/MainLayout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Projects from './pages/Projects';
import ApiTestCases from './pages/ApiTestCases';
import UiTestCases from './pages/UiTestCases';
import TestSuites from './pages/TestSuites';
import Executions from './pages/Executions';
import Environments from './pages/Environments';
import Reports from './pages/Reports';
import Users from './pages/Users';
import Roles from './pages/Roles';
import Resources from './pages/Resources';
import Schedules from './pages/Schedules';
import Notifications from './pages/Notifications';
import AlertRules from './pages/AlertRules';
import SystemLogs from './pages/SystemLogs';
import SystemSettings from './pages/SystemSettings';
import Modules from './pages/Modules';

function AuthGuard({ children }: { children: React.ReactNode }) {
  // 登录守卫：加载中显示空白，未登录跳转登录页，已登录渲染子组件
  const { user, loading } = useAuthStore();
  if (loading) return null;
  if (!user) return <Navigate to='/login' replace />;
  return <>{children}</>;
}

export default function App() {
  // 应用启动时自动恢复用户登录状态（从 localStorage 读取 token 验证）
  const fetchUser = useAuthStore((s) => s.fetchUser);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#1677FF',
          colorSuccess: '#10B981',
          colorWarning: '#F59E0B',
          colorError: '#EF4444',
          colorInfo: '#1677FF',
          colorLink: '#1677FF',
          colorTextBase: '#0F172A',
          colorBgBase: '#FFFFFF',
          colorBgContainer: '#FFFFFF',
          colorBgLayout: '#EEF6FF',
          colorBgElevated: '#FFFFFF',
          colorBorder: '#D7E3F5',
          colorBorderSecondary: '#EEF4FB',
          colorFill: 'rgba(22,119,255,0.07)',
          borderRadius: 8,
          borderRadiusLG: 16,
          borderRadiusSM: 8,
          fontSize: 14,
          fontFamily: "'Inter', 'Fira Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
          fontSizeHeading1: 28,
          fontSizeHeading2: 22,
          fontSizeHeading3: 18,
          lineHeight: 1.6,
          controlHeight: 36,
          boxShadow: '0 8px 24px rgba(47, 102, 176, 0.08)',
          boxShadowSecondary: '0 18px 42px rgba(47, 102, 176, 0.12)',
        },
      }}
    >
      <BrowserRouter>
        <AntApp>
          <Routes>
          <Route path='/login' element={<Login />} />
          {/* 所有需要登录的页面通过 AuthGuard + MainLayout 统一包裹 */}
          <Route
            element={
              <AuthGuard>
                <MainLayout />
              </AuthGuard>
            }
          >
            <Route path='/' element={<Dashboard />} />
            <Route path='/projects' element={<Projects />} />
            <Route path='/modules' element={<Modules />} />
            <Route path='/api-testcases' element={<ApiTestCases />} />
            <Route path='/ui-testcases' element={<UiTestCases />} />
            <Route path='/suites' element={<TestSuites />} />
            <Route path='/executions' element={<Executions />} />
            <Route path='/environments' element={<Environments />} />
            <Route path='/reports' element={<Reports />} />
            <Route path='/users' element={<Users />} />
            <Route path='/roles' element={<Roles />} />
            <Route path='/resources' element={<Resources />} />
            <Route path='/schedules' element={<Schedules />} />
            <Route path='/notifications' element={<Notifications />} />
            <Route path='/system-settings' element={<SystemSettings />} />
            <Route path='/alert-rules' element={<AlertRules />} />
            <Route path='/system-logs' element={<SystemLogs />} />
          </Route>
        </Routes>
        </AntApp>
      </BrowserRouter>
    </ConfigProvider>
  );
}
