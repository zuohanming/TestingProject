/**
 * 项目管理页 — 项目列表 CRUD
 */
import { useEffect, useState } from 'react';
import { Button, Card, Col, Form, Input, Modal, Popconfirm, Row, Select, Tag, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { projectsApi } from '../../api';
import type { Project } from '../../types';

export default function Projects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [form] = Form.useForm();

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const res = await projectsApi.list();
      setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, []);

  const handleSubmit = async () => {
    const raw = form.getFieldsValue();
    if (raw.global_variables && typeof raw.global_variables === 'string') {
      try { raw.global_variables = JSON.parse(raw.global_variables); } catch { /* keep as string */ }
    }
    try {
      if (editing) {
        await projectsApi.update(editing.id, raw);
        message.success('项目更新成功');
      } else {
        await projectsApi.create(raw);
        message.success('项目创建成功');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchProjects();
    } catch {
      message.error('操作失败');
    }
  };

  const handleDelete = async (id: number) => {
    await projectsApi.remove(id);
    message.success('项目已删除');
    fetchProjects();
  };

  const openEdit = (p: Project) => {
    setEditing(p);
    form.setFieldsValue({
      ...p,
      global_variables: p.global_variables ? JSON.stringify(p.global_variables, null, 2) : '',
    });
    setModalOpen(true);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>项目管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            管理测试项目与模块
          </p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>
          新建项目
        </Button>
      </div>

      {loading && projects.length === 0 ? (
        <Row gutter={[16, 16]}>
          {[1, 2, 3, 4].map((n) => (
            <Col xs={24} sm={12} md={8} lg={6} key={n}>
              <Card loading style={{ height: 140 }} />
            </Col>
          ))}
        </Row>
      ) : (
        <Row gutter={[16, 16]}>
          {projects.map((p, i) => (
            <Col xs={24} sm={12} md={8} lg={6} key={p.id}>
              <Card
                title={
                  <a href={`/api-testcases?project_id=${p.id}`}
                    style={{ color: '#0F172A', fontWeight: 700, fontSize: 15 }}>
                    {p.name}
                  </a>
                }
                extra={
                  <>
                    <Button type="link" size="small" onClick={() => openEdit(p)}>编辑</Button>
                    <Popconfirm title="确认删除?" onConfirm={() => handleDelete(p.id)}>
                      <Button type="link" size="small" danger>删除</Button>
                    </Popconfirm>
                  </>
                }
                hoverable
                style={{
                  animation: `fadeIn ${250 + i * 70}ms ease both`,
                  borderTop: '3px solid #1677FF',
                }}
              >
                <p style={{ color: 'var(--color-text-muted)', fontSize: 13, minHeight: 32, marginBottom: 12 }}>
                  {p.description || '暂无描述'}
                </p>
                {(p.modules && p.modules.length > 0) && (
                  <div style={{ marginTop: 8 }}>
                    {p.modules.map((m) => <Tag key={m} color="processing" style={{ marginBottom: 4 }}>{m}</Tag>)}
                  </div>
                )}
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Modal
        title={editing ? '编辑项目' : '新建项目'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={() => form.submit()}
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit}>
          <Form.Item name="name" label="项目名称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="modules" label="预定义模块">
            <Select mode="tags" placeholder="输入模块路径后回车，如：登录模块/密码登录" />
          </Form.Item>
          <Form.Item name="global_variables" label="全局变量 (JSON)" extra="在用例中使用 {{变量名}} 或 ${变量名} 引用，运行时自动替换">
            <Input.TextArea rows={4} placeholder='{"base_url": "https://api.example.com", "token": "xxx"}' />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
