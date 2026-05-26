/**
 * 主布局组件（侧边栏 + 顶栏 + 内容区）
 * - 侧边栏：动态菜单（从 RBAC 资源 API 获取，失败使用静态回退菜单）
 * - 顶栏：折叠按钮 + 通知铃铛（30秒轮询未读数） + 用户名 + 退出
 * - 内容区：<Outlet /> 渲染子路由页面
 */
import { useEffect, useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Badge, Button, Dropdown, Layout, Menu } from 'antd';
import {
  DashboardOutlined,
  ProjectOutlined,
  ApiOutlined,
  ChromeOutlined,
  AppstoreOutlined,
  PlayCircleOutlined,
  SettingOutlined,
  FileTextOutlined,
  LogoutOutlined,
  UserOutlined,
  ClockCircleOutlined,
  BellOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  AlertOutlined,
  TeamOutlined,
  KeyOutlined,
  FileSearchOutlined,
  ScheduleOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/authStore';
import { notificationsApi, resourcesApi } from '../../api';

const { Header, Sider, Content } = Layout;

// 字符串图标名 → React 图标组件映射
const ICON_MAP: Record<string, React.ReactNode> = {
  DashboardOutlined: <DashboardOutlined />,
  ProjectOutlined: <ProjectOutlined />,
  ApiOutlined: <ApiOutlined />,
  ChromeOutlined: <ChromeOutlined />,
  AppstoreOutlined: <AppstoreOutlined />,
  PlayCircleOutlined: <PlayCircleOutlined />,
  SettingOutlined: <SettingOutlined />,
  FileTextOutlined: <FileTextOutlined />,
  UserOutlined: <UserOutlined />,
  ClockCircleOutlined: <ClockCircleOutlined />,
  AlertOutlined: <AlertOutlined />,
  TeamOutlined: <TeamOutlined />,
  KeyOutlined: <KeyOutlined />,
  FileSearchOutlined: <FileSearchOutlined />,
  ScheduleOutlined: <ScheduleOutlined />,
};

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [unreadCount, setUnreadCount] = useState(0);
  const [menuItems, setMenuItems] = useState<any[]>([]);
  const [openKeys, setOpenKeys] = useState<string[]>([]);

  // 每 30 秒轮询未读通知数量
  useEffect(() => {
    const fetchCount = async () => {
      try {
        const res = await notificationsApi.unreadCount();
        setUnreadCount(res.data.count);
      } catch {}
    };
    fetchCount();
    const interval = setInterval(fetchCount, 30000);
    return () => clearInterval(interval);
  }, []);

  // 从 RBAC API 动态获取菜单树，失败时回退到静态菜单
  useEffect(() => {
    const fetchMenus = async () => {
      // 静态回退菜单（API 不可用时使用）
      const fallback = [
        { key: '/', icon: <DashboardOutlined />, label: '仪表盘' },
        {
          key: '/basic-data', icon: <ProjectOutlined />, label: '基础数据',
          children: [
            { key: '/projects', icon: <ProjectOutlined />, label: '项目管理' },
            { key: '/modules', icon: <AppstoreOutlined />, label: '模块管理' },
          ],
        },
        { key: '/api-testcases', icon: <ApiOutlined />, label: '接口用例' },
        { key: '/ui-testcases', icon: <ChromeOutlined />, label: 'UI用例' },
        { key: '/suites', icon: <AppstoreOutlined />, label: '测试套件' },
        { key: '/schedules', icon: <ScheduleOutlined />, label: '定时调度' },
        { key: '/executions', icon: <PlayCircleOutlined />, label: '执行历史' },
        { key: '/reports', icon: <FileTextOutlined />, label: '测试报告' },
        { key: '/environments', icon: <SettingOutlined />, label: '环境管理' },
        { key: '/alert-rules', icon: <AlertOutlined />, label: '告警规则' },
        { key: '/users', icon: <UserOutlined />, label: '用户管理' },
        { key: '/roles', icon: <TeamOutlined />, label: '角色管理' },
        { key: '/resources', icon: <KeyOutlined />, label: '资源管理' },
        { key: '/system-settings', icon: <SettingOutlined />, label: '系统设置' },
        { key: '/system-logs', icon: <FileSearchOutlined />, label: '系统日志' },
      ];
      try {
        const res = await resourcesApi.getMenus();
        const tree = res.data;
        if (!tree || (Array.isArray(tree) && tree.length === 0)) {
          setMenuItems(fallback);
          setOpenKeys([]);
          return;
        }
        // 将 Resource 树转换为 Ant Design Menu 的 items 格式
        const toMenuItems = (nodes: any[]): any[] =>
          nodes.map((n: any) => {
            const item: any = {
              key: n.menu_path || n.code,
              icon: ICON_MAP[n.menu_icon] || null,
              label: n.name,
            };
            if (n.children && n.children.length > 0) {
              item.children = toMenuItems(n.children);
            }
            return item;
          });
        const items = toMenuItems(tree);
        setMenuItems(items);
        // 自动展开包含当前路径的菜单分组
        for (const item of items) {
          if (item.children?.some((c: any) => location.pathname.startsWith(c.key) && c.key !== '/')) {
            setOpenKeys([item.key]);
            return;
          }
        }
      } catch {
        setMenuItems(fallback);
        setOpenKeys([]);
      }
    };
    fetchMenus();
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // 递归查找菜单项（判断点击的是叶子节点还是父节点）
  const findItemByKey = (items: any[], key: string): any | null => {
    for (const item of items) {
      if (item.key === key) return item;
      if (item.children) {
        const found = findItemByKey(item.children, key);
        if (found) return found;
      }
    }
    return null;
  };

  // 根据当前路径匹配选中的菜单项
  const findSelectedKey = (): string => {
    const path = location.pathname;
    for (const item of menuItems) {
      if (item.children) {
        for (const child of item.children) {
          if (path.startsWith(child.key) && child.key !== '/') return child.key;
        }
      }
      if (path.startsWith(item.key) && item.key !== '/') return item.key;
    }
    return path === '/' ? '/' : '/';
  };

  const selectedKey = findSelectedKey();

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--gradient-hero)' }}>
      {/* 侧边栏 */}
      <Sider
        trigger={null}
        collapsible
        collapsed={collapsed}
        width={240}
        style={{
          background: 'rgba(255,255,255,0.92)',
          borderRight: '1px solid #D7DCE5',
          boxShadow: '12px 0 30px rgba(47,102,176,0.06)',
          backdropFilter: 'blur(18px)',
        }}
      >
        {/* Logo 区域 */}
        <div style={{
          height: 56,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderBottom: '1px solid #EEF4FB',
          marginBottom: 4,
        }}>
          <span style={{
            display: 'inline-grid',
            placeItems: 'center',
            width: collapsed ? 34 : 30,
            height: collapsed ? 34 : 30,
            borderRadius: 10,
            background: 'linear-gradient(145deg, #178bff, #0858df)',
            color: '#fff',
            fontWeight: 800,
            boxShadow: '0 10px 22px rgba(24,119,242,0.22)',
          }}>
            {collapsed ? 'T' : '自'}
          </span>
          {!collapsed && (
            <span style={{
              fontWeight: 800,
              fontSize: 18,
              color: '#0F172A',
              letterSpacing: 0,
              fontFamily: "'Inter', 'Fira Sans', system-ui, sans-serif",
            }}>
              自动化测试平台
            </span>
          )}
        </div>
        <Menu
          mode='inline'
          selectedKeys={[selectedKey]}
          openKeys={openKeys}
          onOpenChange={setOpenKeys}
          items={menuItems}
          onClick={({ key }) => {
            const item = findItemByKey(menuItems, key);
            if (item && !item.children) navigate(key);
          }}
          style={{
            background: 'transparent',
            borderInlineEnd: 'none',
            padding: '8px 8px 0',
            fontWeight: 500,
          }}
        />
      </Sider>

      <Layout>
        {/* 顶栏 — 白色清爽 */}
        <Header style={{
          background: 'rgba(255,255,255,0.86)',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid #D7DCE5',
          boxShadow: '0 8px 24px rgba(47,102,176,0.06)',
          backdropFilter: 'blur(18px)',
          height: 56,
          lineHeight: '56px',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}>
          <Button
            type='text'
            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            onClick={() => setCollapsed(!collapsed)}
            style={{ fontSize: 16, color: '#64748B' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Dropdown menu={{ items: [{ key: 'notifications', label: '查看通知', onClick: () => navigate('/notifications') }] }}>
              <Badge count={unreadCount} size='small' offset={[-2, 2]}>
                <BellOutlined style={{ fontSize: 18, cursor: 'pointer', color: '#64748B' }} />
              </Badge>
            </Dropdown>
            <span style={{ color: '#334155', fontWeight: 600 }}>{user?.username}</span>
            <Button type='text' icon={<LogoutOutlined />} onClick={handleLogout} style={{ color: '#64748B' }}>
              退出
            </Button>
          </div>
        </Header>

        {/* 内容区 */}
        <Content style={{
          position: 'relative',
          zIndex: 1,
          minHeight: 280,
          padding: 24,
          background: 'transparent',
          overflow: 'hidden',
        }}>
          <div style={{
            position: 'absolute',
            inset: 0,
            zIndex: -1,
            pointerEvents: 'none',
            backgroundImage: [
              'linear-gradient(28deg, transparent 0 58%, rgba(88,142,218,0.15) 58.1%, transparent 58.4%)',
              'linear-gradient(-18deg, transparent 0 78%, rgba(255,255,255,0.7) 78.1%, transparent 78.4%)',
            ].join(','),
          }} />
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
