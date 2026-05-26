import { useEffect, useState } from 'react';
import { Button, Checkbox, Form, message, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { usersApi, rolesApi, resourcesApi } from '../../api';
import type { Role } from '../../types';

interface UserItem {
  id: number;
  username: string;
  email: string;
  role: string;
  is_active: boolean;
}

const ROLE_OPTIONS = [
  { label: '管理员 (admin)', value: 'admin' },
  { label: '成员 (member)', value: 'member' },
  { label: '观察者 (viewer)', value: 'viewer' },
];

const ROLE_COLORS: Record<string, string> = { admin: 'red', member: 'blue', viewer: 'default' };
const ROLE_LABELS: Record<string, string> = { admin: '管理员', member: '成员', viewer: '观察者' };

export default function Users() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [allRoles, setAllRoles] = useState<Role[]>([]);
  const [userRoleIds, setUserRoleIds] = useState<number[]>([]);
  const [form] = Form.useForm();

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await usersApi.list();
      setUsers(res.data);
    } catch {
      message.error('获取用户列表失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchRoles = async () => {
    try {
      const res = await rolesApi.list();
      setAllRoles(res.data);
    } catch { /* ignore */ }
  };

  useEffect(() => { fetchUsers(); fetchRoles(); }, []);

  const openEdit = (u: UserItem) => {
    setEditingUser(u);
    form.setFieldsValue({ role: u.role, is_active: u.is_active });
    setEditOpen(true);
  };

  const handleSave = async () => {
    if (!editingUser) return;
    try {
      await usersApi.update(editingUser.id, form.getFieldsValue());
      message.success('已更新');
      setEditOpen(false);
      fetchUsers();
    } catch {
      message.error('更新失败');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await usersApi.remove(id);
      message.success('已删除');
      fetchUsers();
    } catch {
      message.error('删除失败');
    }
  };

  const openRoleAssign = async (u: UserItem) => {
    setEditingUser(u);
    try {
      const res = await resourcesApi.getUserRoles(u.id);
      setUserRoleIds(res.data.map((r: any) => r.id));
    } catch { setUserRoleIds([]); }
    setRoleOpen(true);
  };

  const handleRoleSave = async () => {
    if (!editingUser) return;
    try {
      await resourcesApi.assignUserRoles(editingUser.id, userRoleIds);
      message.success('角色已分配');
      setRoleOpen(false);
    } catch { message.error('分配失败'); }
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 70 },
    { title: '用户名', dataIndex: 'username', key: 'username' },
    { title: '邮箱', dataIndex: 'email', key: 'email' },
    {
      title: '角色', dataIndex: 'role', key: 'role', width: 100,
      render: (v: string) => <Tag color={ROLE_COLORS[v]}>{ROLE_LABELS[v] || v}</Tag>,
    },
    {
      title: '状态', dataIndex: 'is_active', key: 'is_active', width: 80,
      render: (v: boolean) => v ? <Tag color='success'>正常</Tag> : <Tag color='error'>已禁用</Tag>,
    },
    {
      title: '操作', key: 'actions', width: 220,
      render: (_: unknown, r: UserItem) => (
        <Space>
          <Button type='link' size='small' onClick={() => openEdit(r)}>编辑</Button>
          <Button type='link' size='small' onClick={() => openRoleAssign(r)}>分配角色</Button>
          <Popconfirm title='确定删除该用户？' onConfirm={() => handleDelete(r.id)}>
            <Button type='link' size='small' danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>用户管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            管理平台用户、传统角色与 RBAC 角色分配
          </p>
        </div>
      </div>
      <Table rowKey='id' columns={columns} dataSource={users} loading={loading} />

      <Modal
        title='编辑用户'
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={handleSave}
      >
        <Form form={form} layout='vertical' style={{ marginTop: 16 }}>
          <Form.Item label='角色' name='role'>
            <Select options={ROLE_OPTIONS} />
          </Form.Item>
          <Form.Item label='启用' name='is_active' valuePropName='checked'>
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title='分配 RBAC 角色'
        open={roleOpen}
        onCancel={() => setRoleOpen(false)}
        onOk={handleRoleSave}
      >
        <div style={{ marginTop: 16 }}>
          <Checkbox.Group
            options={allRoles.map(r => ({ label: r.name + (r.is_system ? ' (系统)' : ''), value: r.id }))}
            value={userRoleIds}
            onChange={(vals) => setUserRoleIds(vals as number[])}
          />
        </div>
        <div style={{ marginTop: 12, color: 'var(--color-text-muted)', fontSize: 12 }}>
          传统角色字段保持不变；RBAC 角色用于资源级权限控制。
        </div>
      </Modal>
    </div>
  );
}
