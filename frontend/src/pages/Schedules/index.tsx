import { useEffect, useState } from 'react';
import { Button, Form, Input, message, Modal, Popconfirm, Select, Space, Switch, Table } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { executionsApi, schedulesApi, projectsApi } from '../../api';
import type { Project } from '../../types';

interface ScheduleItem {
  id: number;
  project_id: number;
  name: string;
  case_type: string;
  case_id: number | null;
  suite_id: number | null;
  env_id: number | null;
  cron_expression: string;
  enabled: boolean;
  created_by: number;
  last_run_at: string | null;
  created_at: string;
  updated_at: string;
}

const fmtDate = (s: string) => {
  const d = new Date(s);
  return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
};

export default function Schedules() {
  const [projectId, setProjectId] = useState<number>(0);
  const [filterName, setFilterName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleItem | null>(null);
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
  };

  const fetchSchedules = async () => {
    setLoading(true);
    try {
      const res = await schedulesApi.list(projectId, filterName || undefined);
      setSchedules(res.data.items || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);
  useEffect(() => { fetchSchedules(); }, []);

  const handleFilter = () => {
    fetchSchedules();
  };

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ case_type: 'api', enabled: true });
    setModalOpen(true);
  };

  const openEdit = (s: ScheduleItem) => {
    setEditing(s);
    form.setFieldsValue(s);
    setModalOpen(true);
  };

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    const pid = editing ? editing.project_id : values.project_id;
    if (!pid) { message.warning('请选择项目'); return; }
    try {
      if (editing) {
        await schedulesApi.update(pid, editing.id, values);
        message.success('已更新');
      } else {
        await schedulesApi.create(pid, values);
        message.success('已创建');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchSchedules();
    } catch { message.error('保存失败'); }
  };

  const handleRun = async (s: ScheduleItem) => {
    try {
      await executionsApi.run({
        project_id: s.project_id,
        case_type: s.case_type,
        case_id: s.case_id || undefined,
        suite_id: s.suite_id || undefined,
        env_id: s.env_id || undefined,
      });
      message.success('已手动触发');
    } catch { message.error('触发失败'); }
  };

  const handleDelete = async (pid: number, id: number) => {
    await schedulesApi.remove(pid, id);
    message.success('已删除');
    fetchSchedules();
  };

  const columns = [
    { title: '调度名称', dataIndex: 'name', key: 'name', width: 200 },
    { title: 'Cron表达式', dataIndex: 'cron_expression', key: 'cron_expression', width: 140 },
    {
      title: '上次执行', dataIndex: 'last_run_at', key: 'last_run_at', width: 160,
      render: (v: string | null) => v ? fmtDate(v) : '-',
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
      render: (_: unknown, r: ScheduleItem) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => handleRun(r)}>立即执行</Button>
          <Button type="link" size="small" onClick={() => openEdit(r)}>编辑</Button>
          <Popconfirm title="确定删除？" onConfirm={() => handleDelete(r.project_id, r.id)}>
            <Button type="link" size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>定时调度</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            按项目配置用例、套件的周期执行计划
          </p>
        </div>
        <Button type="primary" onClick={openCreate}>新建调度</Button>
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
              placeholder="搜索调度名称"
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
        dataSource={schedules}
        loading={loading}
        bordered
        size="small"
        rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
        style={{ fontSize: 13 }}
      />

      <Modal
        title={editing ? '编辑调度' : '新建调度'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={handleSubmit}
        width={500}
      >
        <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
          {!editing && (
            <Form.Item name="project_id" label="所属项目" rules={[{ required: true, message: '请选择项目' }]}>
              <Select
                placeholder="选择项目"
                options={projects.map((p) => ({ label: p.name, value: p.id }))}
              />
            </Form.Item>
          )}
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input placeholder="例如：每日凌晨执行" />
          </Form.Item>
          <Form.Item name="case_type" label="测试类型">
            <Select options={[
              { label: 'API 接口测试', value: 'api' },
              { label: 'UI 自动化测试', value: 'ui' },
              { label: '测试套件', value: 'suite' },
            ]} />
          </Form.Item>
          <Form.Item name="case_id" label="用例 ID (非套件时填写)">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="suite_id" label="套件 ID (套件类型时填写)">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="env_id" label="环境 ID (可选)">
            <Input type="number" />
          </Form.Item>
          <Form.Item name="cron_expression" label="Cron 表达式" rules={[{ required: true }]}
            extra="格式：分 时 日 月 周 (例如 0 2 * * * 表示每天凌晨2点)">
            <Input placeholder="0 2 * * *" />
          </Form.Item>
          <Form.Item name="enabled" label="启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
