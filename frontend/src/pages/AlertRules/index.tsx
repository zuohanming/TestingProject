import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, message } from 'antd';
import { alertRulesApi, projectsApi } from '../../api';
import type { AlertRule, Project } from '../../types';

export default function AlertRules() {
  const [searchParams] = useSearchParams();
  const [projectId, setProjectId] = useState<number>(Number(searchParams.get('project_id')) || 0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AlertRule | null>(null);
  const [form] = Form.useForm();

  useEffect(() => { projectsApi.list().then((r) => setProjects(Array.isArray(r.data) ? r.data : (r.data.items || []))); }, []);

  useEffect(() => {
    if (!projectId) return;
    setLoading(true);
    alertRulesApi.list(projectId).then((r) => setRules(r.data)).finally(() => setLoading(false));
  }, [projectId]);

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    try {
      if (editing) {
        await alertRulesApi.update(projectId, editing.id, values);
        message.success('更新成功');
      } else {
        await alertRulesApi.create(projectId, values);
        message.success('创建成功');
      }
      setModalOpen(false); setEditing(null); form.resetFields();
      alertRulesApi.list(projectId).then((r) => setRules(r.data));
    } catch { message.error('操作失败'); }
  };

  const handleDelete = async (id: number) => {
    await alertRulesApi.remove(projectId, id);
    message.success('已删除');
    alertRulesApi.list(projectId).then((r) => setRules(r.data));
  };

  const columns = [
    { title: '规则名称', dataIndex: 'name', key: 'name' },
    { title: '失败率阈值', dataIndex: 'threshold', key: 'threshold', width: 120, render: (v: number) => `${v}%` },
    {
      title: '启用', dataIndex: 'enabled', key: 'enabled', width: 80,
      render: (_: boolean, r: AlertRule) => (
        <Switch size="small" checked={r.enabled} onChange={async (checked) => {
          await alertRulesApi.update(projectId, r.id, { enabled: checked });
          alertRulesApi.list(projectId).then((res) => setRules(res.data));
        }} />
      ),
    },
    {
      title: '操作', key: 'actions', width: 120,
      render: (_: unknown, r: AlertRule) => (
        <Space>
          <Button type="link" size="small" onClick={() => { setEditing(r); form.setFieldsValue(r); setModalOpen(true); }}>编辑</Button>
          <Button type="link" size="small" danger onClick={() => handleDelete(r.id)}>删除</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>告警规则</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            配置项目失败率阈值与通知策略
          </p>
        </div>
        <Button type="primary" disabled={!projectId} onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>
          新建告警规则
        </Button>
      </div>
      <div className="page-toolbar">
        <Space>
          <span>选择项目：</span>
          <Select
            style={{ width: 200 }}
            placeholder="选择项目"
            value={projectId || undefined}
            onChange={(val: number) => setProjectId(val)}
            options={projects.map((p) => ({ label: p.name, value: p.id }))}
          />
        </Space>
      </div>
      <Table rowKey="id" columns={columns} dataSource={rules} loading={loading} />
      <Modal
        title={editing ? '编辑告警规则' : '新建告警规则'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={handleSubmit}
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="规则名称" rules={[{ required: true }]}>
            <Input placeholder="例如：API测试失败率告警" />
          </Form.Item>
          <Form.Item name="threshold" label="失败率阈值(%)" rules={[{ required: true, message: '请输入0-100的阈值' }]}>
            <InputNumber min={0} max={100} style={{ width: '100%' }} placeholder="超过此阈值将触发告警通知" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
