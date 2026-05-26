/**
 * 测试套件页 — 套件列表 CRUD + 穿梭框选择用例（API/UI 混合）
 */
import { useEffect, useState } from 'react';
import { Button, Form, Input, Modal, Select, Space, Table, Transfer, message } from 'antd';
import { SearchOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { executionsApi, suitesApi, apiTestCasesApi, uiTestCasesApi, projectsApi } from '../../api';
import type { TestSuite, ApiTestCase, UiTestCase, Project, CaseIdRef } from '../../types';

export default function TestSuites() {
  const [projectId, setProjectId] = useState<number>(0);
  const [filterName, setFilterName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [suites, setSuites] = useState<TestSuite[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TestSuite | null>(null);
  const [apiCases, setApiCases] = useState<ApiTestCase[]>([]);
  const [uiCases, setUiCases] = useState<UiTestCase[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
  };

  const fetchSuites = async () => {
    setLoading(true);
    try {
      const res = await suitesApi.list(projectId, filterName || undefined);
      setSuites(res.data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);
  useEffect(() => { fetchSuites(); }, []);

  const handleFilter = () => {
    fetchSuites();
  };

  const loadCases = async (pid: number) => {
    if (!pid) return;
    try {
      const [aRes, uRes] = await Promise.all([
        apiTestCasesApi.list(pid),
        uiTestCasesApi.list(pid),
      ]);
      setApiCases(aRes.data.items || []);
      setUiCases(uRes.data.items || []);
    } catch {
      message.error('加载用例列表失败');
    }
  };

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    const pid = editing ? editing.project_id : values.project_id;
    if (!pid) { message.warning('请选择项目'); return; }
    const caseIds: CaseIdRef[] = selectedKeys.map((k) => {
      const [type, id] = k.split(':');
      return { type: type as 'api' | 'ui', id: Number(id) };
    });
    try {
      if (editing) {
        await suitesApi.update(pid, editing.id, { ...values, case_ids: caseIds });
        message.success('更新成功');
      } else {
        await suitesApi.create(pid, { ...values, case_ids: caseIds });
        message.success('创建成功');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      setSelectedKeys([]);
      fetchSuites();
    } catch {
      message.error('操作失败');
    }
  };

  const handleDelete = async (pid: number, id: number) => {
    await suitesApi.remove(pid, id);
    message.success('已删除');
    fetchSuites();
  };

  const fmtDate = (s: string) => {
    const d = new Date(s);
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const transferData = [
    ...apiCases.map((c) => ({ key: `api:${c.id}`, title: `[API] ${c.name} (${c.method} ${c.url})` })),
    ...uiCases.map((c) => ({ key: `ui:${c.id}`, title: `[UI] ${c.name}` })),
  ];

  const columns = [
    { title: '套件名称', dataIndex: 'name', key: 'name', width: 200 },
    { title: '描述', dataIndex: 'description', key: 'description', ellipsis: true },
    {
      title: '用例数', key: 'count', width: 80, align: 'center' as const,
      render: (_: unknown, r: TestSuite) => (r.case_ids || []).length,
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
      title: '操作', key: 'actions', width: 160,
      render: (_: unknown, r: TestSuite) => (
        <Space size={0}>
          <Button type="link" size="small" icon={<PlayCircleOutlined />} onClick={async () => {
            try {
              await executionsApi.run({ project_id: r.project_id, case_type: 'suite', suite_id: r.id });
              message.success('已提交执行');
            } catch { message.error('提交执行失败'); }
          }}>执行</Button>
          <Button type="link" size="small" onClick={() => {
            setEditing(r);
            form.setFieldsValue(r);
            setSelectedKeys((r.case_ids || []).map((c: CaseIdRef) => `${c.type}:${c.id}`));
            setModalOpen(true);
            loadCases(r.project_id);
          }}>编辑</Button>
          <Button type="link" size="small" danger onClick={() => handleDelete(r.project_id, r.id)}>删除</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>测试套件</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            管理 API/UI 混合测试套件
          </p>
        </div>
        <Button type="primary" onClick={() => {
          setEditing(null);
          form.resetFields();
          setSelectedKeys([]);
          setApiCases([]);
          setUiCases([]);
          setModalOpen(true);
        }}>
          新建套件
        </Button>
      </div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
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
              placeholder="搜索套件名称"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              onPressEnter={handleFilter}
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
            />
            <Button type="primary" onClick={handleFilter}>筛选</Button>
          </Space>
          <Button type="primary" onClick={() => {
            setEditing(null);
            form.resetFields();
            setSelectedKeys([]);
            setApiCases([]);
            setUiCases([]);
            setModalOpen(true);
          }}>
            新建套件
          </Button>
        </div>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={suites}
        loading={loading}
        bordered
        size="small"
        rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
        style={{ fontSize: 13 }}
      />

      <Modal
        title={editing ? '编辑套件' : '新建套件'}
        open={modalOpen}
        width={800}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={handleSubmit}
      >
        <Form form={form} layout="vertical">
          {!editing && (
            <Form.Item name="project_id" label="所属项目" rules={[{ required: true, message: '请选择项目' }]}>
              <Select
                placeholder="选择项目"
                options={projects.map((p) => ({ label: p.name, value: p.id }))}
                onChange={(val: number) => { if (val) loadCases(val); }}
              />
            </Form.Item>
          )}
          <Form.Item name="name" label="套件名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label="选择用例">
            {/* @ts-ignore - antd Transfer Key[] vs string[] mismatch */}
            <Transfer
              dataSource={transferData}
              targetKeys={selectedKeys}
              onChange={(e) => setSelectedKeys(e as unknown as string[])}
              render={(item: { title: string }) => item.title}
              listStyle={{ width: 350, height: 400 }}
              oneWay
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
