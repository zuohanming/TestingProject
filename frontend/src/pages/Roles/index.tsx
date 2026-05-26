import { useEffect, useState } from 'react';
import { Button, Form, Input, message, Modal, Popconfirm, Space, Table, Tree } from 'antd';
import { rolesApi, resourcesApi } from '../../api';
import type { Role, Resource } from '../../types';

export default function Roles() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [resourceOpen, setResourceOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [allResources, setAllResources] = useState<Resource[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<number[]>([]);
  const [form] = Form.useForm();

  const fetchRoles = async () => {
    setLoading(true);
    try {
      const res = await rolesApi.list();
      setRoles(res.data);
    } catch { message.error('获取角色列表失败'); }
    finally { setLoading(false); }
  };

  const fetchResources = async () => {
    try {
      const res = await resourcesApi.list();
      setAllResources(res.data);
    } catch { message.error('获取资源列表失败'); }
  };

  useEffect(() => { fetchRoles(); fetchResources(); }, []);

  const openCreate = () => {
    setEditingRole(null);
    form.resetFields();
    setEditOpen(true);
  };

  const openEdit = (r: Role) => {
    setEditingRole(r);
    form.setFieldsValue({ name: r.name, description: r.description });
    setEditOpen(true);
  };

  const handleSave = async () => {
    const values = form.getFieldsValue();
    try {
      if (editingRole) {
        await rolesApi.update(editingRole.id, values);
        message.success('已更新');
      } else {
        await rolesApi.create(values);
        message.success('已创建');
      }
      setEditOpen(false);
      fetchRoles();
    } catch { message.error('操作失败'); }
  };

  const handleDelete = async (id: number) => {
    try { await rolesApi.remove(id); message.success('已删除'); fetchRoles(); }
    catch { message.error('删除失败'); }
  };

  const openResourceAssign = async (r: Role) => {
    setEditingRole(r);
    try {
      const res = await rolesApi.getResources(r.id);
      setCheckedKeys(res.data);
    } catch { setCheckedKeys([]); }
    setResourceOpen(true);
  };

  const handleResourceSave = async () => {
    if (!editingRole) return;
    try {
      await rolesApi.assignResources(editingRole.id, checkedKeys);
      message.success('资源已分配');
      setResourceOpen(false);
      fetchRoles();
    } catch { message.error('分配失败'); }
  };

  const treeData = (nodes: Resource[]): any[] =>
    nodes.map(n => ({
      title: n.name + (n.menu_path ? ' (' + n.menu_path + ')' : ''),
      key: n.id,
      children: n.children ? treeData(n.children) : [],
    }));

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 70 },
    { title: '名称', dataIndex: 'name', key: 'name' },
    { title: '描述', dataIndex: 'description', key: 'description' },
    { title: '类型', dataIndex: 'is_system', key: 'is_system', width: 90,
      render: (v: boolean) => v ? '系统内置' : '自定义' },
    { title: '资源数', dataIndex: 'resource_ids', key: 'resource_ids', width: 80,
      render: (ids: number[]) => ids.length },
    {
      title: '操作', key: 'actions', width: 280,
      render: (_: unknown, r: Role) => (
        <Space>
          <Button type='link' size='small' onClick={() => openEdit(r)}>编辑</Button>
          <Button type='link' size='small' onClick={() => openResourceAssign(r)}>分配资源</Button>
          <Popconfirm title='确定删除？' onConfirm={() => handleDelete(r.id)}
            disabled={r.is_system}>
            <Button type='link' size='small' danger disabled={r.is_system}>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>角色管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            管理 RBAC 角色与资源权限
          </p>
        </div>
        <Button type='primary' onClick={openCreate}>新建角色</Button>
      </div>
      <Table rowKey='id' columns={columns} dataSource={roles} loading={loading} />

      <Modal title={editingRole ? '编辑角色' : '新建角色'} open={editOpen}
        onCancel={() => setEditOpen(false)} onOk={handleSave}>
        <Form form={form} layout='vertical' style={{ marginTop: 16 }}>
          <Form.Item label='名称' name='name' rules={[{ required: true, message: '请输入名称' }]}>
            <Input />
          </Form.Item>
          <Form.Item label='描述' name='description'>
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title='分配资源权限' open={resourceOpen} width={500}
        onCancel={() => setResourceOpen(false)} onOk={handleResourceSave}>
        <Tree checkable defaultExpandAll
          checkedKeys={checkedKeys}
          onCheck={(keys: any) => setCheckedKeys(keys as number[])}
          treeData={treeData(allResources)}
          style={{ marginTop: 16 }}
        />
      </Modal>
    </div>
  );
}
