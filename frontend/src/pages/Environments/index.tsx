import { useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Select, Space, Table, message } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { environmentsApi, projectsApi } from '../../api';
import type { Environment, Project } from '../../types';

export default function Environments() {
  const [projectId, setProjectId] = useState<number>(0);
  const [filterName, setFilterName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Environment | null>(null);
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
  };

  const fetchEnvironments = async () => {
    setLoading(true);
    try {
      const res = await environmentsApi.list(projectId, filterName || undefined);
      setEnvironments(res.data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);
  useEffect(() => { fetchEnvironments(); }, []);

  const handleFilter = () => {
    fetchEnvironments();
  };

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    const pid = editing ? editing.project_id : values.project_id;
    if (!pid) { message.warning('请选择项目'); return; }
    try {
      let variables: Record<string, string> = {};
      let headers: Record<string, string> = {};
      try { variables = JSON.parse(values.variables || '{}'); } catch { message.error('变量 JSON 格式错误'); return; }
      try { headers = JSON.parse(values.headers || '{}'); } catch { message.error('请求头 JSON 格式错误'); return; }

      if (editing) {
        await environmentsApi.update(editing.id, {
          name: values.name,
          base_url: values.base_url || '',
          variables,
          headers,
        });
        message.success('更新成功');
      } else {
        await environmentsApi.create(pid, {
          name: values.name,
          base_url: values.base_url || '',
          variables,
          headers,
        });
        message.success('创建成功');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchEnvironments();
    } catch {
      message.error('操作失败');
    }
  };

  const handleDelete = async (id: number) => {
    await environmentsApi.remove(id);
    message.success('已删除');
    fetchEnvironments();
  };

  const fmtDate = (s: string) => {
    const d = new Date(s);
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const columns = [
    { title: '环境名称', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Base URL', dataIndex: 'base_url', key: 'base_url', ellipsis: true },
    {
      title: '变量数', key: 'varCount', width: 80, align: 'center' as const,
      render: (_: unknown, r: Environment) => Object.keys(r.variables || {}).length,
    },
    {
      title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 160,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '修改时间', dataIndex: 'updated_at', key: 'updated_at', width: 160,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '操作', key: 'actions', width: 120,
      render: (_: unknown, r: Environment) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => {
            setEditing(r);
            form.setFieldsValue({
              name: r.name,
              base_url: r.base_url,
              variables: JSON.stringify(r.variables || {}, null, 2),
              headers: JSON.stringify(r.headers || {}, null, 2),
            });
            setModalOpen(true);
          }}>编辑</Button>
          <Button type="link" size="small" danger onClick={() => handleDelete(r.id)}>删除</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>环境管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            管理不同项目的 Base URL、变量与默认请求头
          </p>
        </div>
        <Button type="primary" onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>
          新建环境
        </Button>
      </div>
      <div className="page-toolbar">
          <Space size="middle">
            <Select
              style={{ width: 200 }}
              placeholder="选择项目"
              value={projectId || undefined}
              onChange={(val: number) => setProjectId(val || 0)}
              options={[{ label: '全部项目', value: 0 }, ...projects.map((p) => ({ label: p.name, value: p.id }))]}
            />
            <Input
              style={{ width: 220 }}
              placeholder="搜索环境名称"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              onPressEnter={handleFilter}
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
            />
            <Button type="primary" onClick={handleFilter}>筛选</Button>
          </Space>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={environments}
        loading={loading}
        bordered
        size="small"
        rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
        style={{ fontSize: 13 }}
      />

      <Modal
        title={editing ? '编辑环境' : '新建环境'}
        open={modalOpen}
        width={640}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={handleSubmit}
      >
        <Form form={form} layout="vertical">
          {!editing && (
            <Form.Item name="project_id" label="所属项目" rules={[{ required: true, message: '请选择项目' }]}>
              <Select
                placeholder="选择项目"
                options={projects.map((p) => ({ label: p.name, value: p.id }))}
              />
            </Form.Item>
          )}
          <Form.Item name="name" label="环境名称" rules={[{ required: true }]}>
            <Input placeholder="如：开发环境、测试环境" />
          </Form.Item>
          <Form.Item name="base_url" label="Base URL">
            <Input placeholder="https://api.example.com" />
          </Form.Item>
          <Form.Item name="variables" label="环境变量 (JSON)">
            <Input.TextArea rows={4} placeholder='{"domain": "example.com"}' />
          </Form.Item>
          <Form.Item name="headers" label="默认请求头 (JSON)">
            <Input.TextArea rows={3} placeholder='{"Authorization": "Bearer xxx"}' />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
