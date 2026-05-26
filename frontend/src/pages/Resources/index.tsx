import { useEffect, useState } from 'react';
import { Button, Form, Input, InputNumber, message, Modal, Popconfirm, Select, Space, Table, Tag } from 'antd';
import { resourcesApi } from '../../api';
import type { Resource } from '../../types';

export default function Resources() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [flatResources, setFlatResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<Resource | null>(null);
  const [form] = Form.useForm();

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [treeRes, flatRes] = await Promise.all([resourcesApi.list(), resourcesApi.listFlat()]);
      setResources(treeRes.data);
      setFlatResources(flatRes.data);
    } catch { message.error('获取资源列表失败'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchAll(); }, []);

  const openCreate = (parentId: number | null = null) => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ parent_id: parentId, is_menu: true, sort_order: 0 });
    setEditOpen(true);
  };

  const openEdit = (r: Resource) => {
    setEditing(r);
    form.setFieldsValue(r);
    setEditOpen(true);
  };

  const handleSave = async () => {
    const values = form.getFieldsValue();
    try {
      if (editing) {
        await resourcesApi.update(editing.id, values);
        message.success('已更新');
      } else {
        await resourcesApi.create(values);
        message.success('已创建');
      }
      setEditOpen(false);
      fetchAll();
    } catch { message.error('操作失败'); }
  };

  const handleDelete = async (id: number) => {
    try { await resourcesApi.remove(id); message.success('已删除'); fetchAll(); }
    catch { message.error('删除失败'); }
  };

  const parentOptions = flatResources
    .filter(r => r.is_menu)
    .map(r => ({ label: r.name + ' (' + r.code + ')', value: r.id }));

  const flattenTree = (nodes: Resource[], level: number = 0): any[] => {
    const result: any[] = [];
    for (const n of nodes) {
      result.push({ ...n, _level: level });
      if (n.children) result.push(...flattenTree(n.children, level + 1));
    }
    return result;
  };

  const columns = [
    { title: '名称', dataIndex: 'name', key: 'name',
      render: (v: string, r: any) => (
        <span style={{ paddingLeft: r._level * 24 }}>{r._level > 0 ? '↳ ' : ''}{v}</span>
      )},
    { title: '编码', dataIndex: 'code', key: 'code', width: 180 },
    { title: '类型', dataIndex: 'is_menu', key: 'is_menu', width: 80,
      render: (v: boolean) => v ? <Tag color='blue'>菜单</Tag> : <Tag>权限</Tag> },
    { title: '路径', dataIndex: 'menu_path', key: 'menu_path', width: 140,
      render: (v: string | null) => v || '-' },
    { title: '图标', dataIndex: 'menu_icon', key: 'menu_icon', width: 140,
      render: (v: string | null) => v || '-' },
    { title: '排序', dataIndex: 'sort_order', key: 'sort_order', width: 60 },
    {
      title: '操作', key: 'actions', width: 200,
      render: (_: unknown, r: Resource) => (
        <Space>
          <Button type='link' size='small' onClick={() => openCreate(r.id)}>添加子级</Button>
          <Button type='link' size='small' onClick={() => openEdit(r)}>编辑</Button>
          <Popconfirm title='删除将同时删除子资源' onConfirm={() => handleDelete(r.id)}>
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
          <h2>资源管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            维护菜单资源与权限资源树
          </p>
        </div>
        <Button type='primary' onClick={() => openCreate(null)}>新建资源</Button>
      </div>
      <Table rowKey='id' columns={columns} dataSource={flattenTree(resources)} loading={loading}
        pagination={false} size='small' />

      <Modal title={editing ? '编辑资源' : '新建资源'} open={editOpen}
        onCancel={() => setEditOpen(false)} onOk={handleSave} width={560}>
        <Form form={form} layout='vertical' style={{ marginTop: 16 }}>
          <Form.Item label='名称' name='name' rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label='编码' name='code' rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item label='描述' name='description'>
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label='父级资源' name='parent_id'>
            <Select allowClear placeholder='无（顶级）' options={parentOptions} />
          </Form.Item>
          <Form.Item label='菜单' name='is_menu' valuePropName='checked'>
            <Select options={[{ label: '是（菜单）', value: true }, { label: '否（权限）', value: false }]} />
          </Form.Item>
          <Form.Item label='菜单路径' name='menu_path'>
            <Input placeholder='如 /projects' />
          </Form.Item>
          <Form.Item label='菜单图标' name='menu_icon'>
            <Input placeholder='如 ProjectOutlined' />
          </Form.Item>
          <Form.Item label='排序' name='sort_order'>
            <InputNumber min={0} max={999} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
