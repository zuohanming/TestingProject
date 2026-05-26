/**
 * UI 自动化用例页 — 左侧模块树 + 右侧用例表格 CRUD
 */
import { useEffect, useState, useCallback } from 'react';
import { Button, Card, Dropdown, Form, Input, Modal, Select, Space, Table, Tree, AutoComplete, message } from 'antd';
import { SearchOutlined, DownOutlined, ExportOutlined, ImportOutlined, DownloadOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { executionsApi, uiTestCasesApi, projectsApi, testcaseIOApi, versionsApi } from '../../api';
import type { UiTestCase, Project, ModuleTreeNode } from '../../types';

const ACTION_OPTIONS = [
  { label: '打开页面 (navigate)', value: 'navigate' },
  { label: '点击 (click)', value: 'click' },
  { label: '输入 (fill)', value: 'fill' },
  { label: '逐字输入 (type)', value: 'type' },
  { label: '断言文本 (assert_text)', value: 'assert_text' },
  { label: '断言可见 (assert_visible)', value: 'assert_visible' },
  { label: '等待 (wait)', value: 'wait' },
  { label: '截图 (screenshot)', value: 'screenshot' },
];

export default function UiTestCases() {
  const [projectId, setProjectId] = useState<number>(0);
  const [moduleFilter, setModuleFilter] = useState<string | undefined>(undefined);
  const [filterName, setFilterName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [testCases, setTestCases] = useState<UiTestCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UiTestCase | null>(null);
  const [form] = Form.useForm();
  const [versionOpen, setVersionOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [treeData, setTreeData] = useState<ModuleTreeNode[]>([]);
  const [selectedTreeKey, setSelectedTreeKey] = useState<string>('all');
  const [treeLoading, setTreeLoading] = useState(false);
  const [moduleOptions, setModuleOptions] = useState<{ value: string }[]>([]);
  const [unassignedFilter, setUnassignedFilter] = useState(false);
  const watchedProjectId = Form.useWatch('project_id', form);

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
  };

  const fetchTestCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await uiTestCasesApi.list(projectId, filterName || undefined, moduleFilter);
      let items: UiTestCase[] = res.data.items || [];
      if (unassignedFilter) {
        items = items.filter((tc) => !tc.module);
      }
      setTestCases(items);
    } finally {
      setLoading(false);
    }
  }, [projectId, filterName, moduleFilter, unassignedFilter]);

  const fetchModulesTree = async () => {
    setTreeLoading(true);
    try {
      const res = await uiTestCasesApi.getModulesTree(0);
      const nodes: ModuleTreeNode[] = res.data || [];
      setTreeData(nodes);
      const opts: { value: string }[] = [];
      const walk = (ns: ModuleTreeNode[]) => {
        for (const n of ns) {
          if (n.type === 'module' && n.module) opts.push({ value: n.module });
          if (n.children) walk(n.children);
        }
      };
      walk(nodes);
      setModuleOptions(opts);
    } catch { message.error('获取模块树失败'); }
    finally { setTreeLoading(false); }
  };

  useEffect(() => { fetchProjects(); fetchModulesTree(); }, []);
  useEffect(() => { fetchTestCases(); }, [fetchTestCases]);

  // When project changes in the create form, update module autocomplete options
  useEffect(() => {
    if (watchedProjectId) {
      const proj = projects.find((p) => p.id === watchedProjectId);
      if (proj?.modules) {
        setModuleOptions(proj.modules.map((m) => ({ value: m })));
        return;
      }
    }
    // Fallback: rebuild from tree data (all known module paths)
    const opts: { value: string }[] = [];
    const walk = (ns: ModuleTreeNode[]) => {
      for (const n of ns) {
        if (n.type === 'module' && n.module) opts.push({ value: n.module });
        if (n.children) walk(n.children);
      }
    };
    walk(treeData);
    setModuleOptions(opts);
  }, [watchedProjectId, projects, treeData]);

  const handleTreeSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) return;
    const key = selectedKeys[0] as string;
    setSelectedTreeKey(key);
    setFilterName('');
    setUnassignedFilter(false);

    if (key === 'all') {
      setProjectId(0);
      setModuleFilter(undefined);
    } else if (key.startsWith('p_') && !key.includes('_m_')) {
      setProjectId(parseInt(key.replace('p_', '')));
      setModuleFilter(undefined);
    } else if (key.includes('_m_')) {
      const idx = key.indexOf('_m_');
      const pid = parseInt(key.substring(0, idx).replace('p_', ''));
      const modPath = key.substring(idx + 3);
      setProjectId(pid);
      if (modPath === '__unassigned__') {
        setModuleFilter(undefined);
        setUnassignedFilter(true);
      } else {
        setModuleFilter(modPath);
      }
    }
  };

  const handleSubmit = async () => {
    const values = form.getFieldsValue();
    const pid = editing ? editing.project_id : values.project_id;
    if (!pid) { message.warning('请选择项目'); return; }
    try {
      if (editing) {
        await uiTestCasesApi.update(pid, editing.id, values);
        message.success('更新成功');
      } else {
        await uiTestCasesApi.create(pid, values);
        message.success('创建成功');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchTestCases();
      fetchModulesTree();
    } catch {
      message.error('操作失败');
    }
  };

  const openVersions = async (pid: number, tcId: number) => {
    try {
      const res = await versionsApi.listUi(pid, tcId);
      setVersions(res.data);
    } catch { message.error('获取版本记录失败'); }
    setVersionOpen(true);
  };

  const handleDelete = async (pid: number, id: number) => {
    await uiTestCasesApi.remove(pid, id);
    message.success('已删除');
    fetchTestCases();
    fetchModulesTree();
  };

  const fmtDate = (s: string) => {
    const d = new Date(s);
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const columns = [
    { title: '用例名称', dataIndex: 'name', key: 'name', width: 160, ellipsis: true },
    { title: '模块', dataIndex: 'module', key: 'module', width: 100, ellipsis: true,
      render: (v: string | null) => v || '-',
    },
    { title: '目标URL', dataIndex: 'target_url', key: 'target_url', width: 220, ellipsis: true },
    {
      title: '步骤', key: 'steps', width: 56, align: 'center' as const,
      render: (_: unknown, r: UiTestCase) => (r.steps || []).length,
    },
    {
      title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 140,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '修改时间', dataIndex: 'updated_at', key: 'updated_at', width: 140,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '操作', key: 'actions', width: 200,
      render: (_: unknown, r: UiTestCase) => (
        <Space size={0}>
          <Button type="link" size="small" icon={<PlayCircleOutlined />} onClick={async () => {
            try {
              await executionsApi.run({ project_id: r.project_id, case_type: 'ui', case_id: r.id });
              message.success('已提交执行');
            } catch { message.error('提交执行失败'); }
          }}>执行</Button>
          <Button type="link" size="small" onClick={() => { setEditing(r); form.setFieldsValue(r); setModalOpen(true); }}>编辑</Button>
          <Button type="link" size="small" onClick={() => openVersions(r.project_id, r.id)}>版本</Button>
          <Button type="link" size="small" danger onClick={() => handleDelete(r.project_id, r.id)}>删除</Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>UI 用例</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            按项目模块编排 Playwright UI 自动化步骤
          </p>
        </div>
      </div>
    <div className="page-split">
      {/* 左侧：模块树 */}
      <Card
        size="small"
        title="用例模块"
        style={{ width: 280, flexShrink: 0 }}
        styles={{ body: { padding: 8 } }}
      >
        <Tree
          treeData={treeData as any}
          selectedKeys={[selectedTreeKey]}
          onSelect={handleTreeSelect}
          defaultExpandAll
          showLine={{ showLeafIcon: false }}
          style={{}}
        />
      </Card>

      {/* 右侧：工具栏 + 表格 */}
      <div className="page-split-main">
        <div className="page-toolbar">
          <Space size="middle">
            <Input
              style={{ width: 220 }}
              placeholder="搜索用例名称"
              value={filterName}
              onChange={(e) => setFilterName(e.target.value)}
              onPressEnter={() => fetchTestCases()}
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
            />
          </Space>
          <Space>
            <Button type="primary" onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>
              新建UI用例
            </Button>
            <Dropdown menu={{
              items: [
                {
                  key: 'export', icon: <ExportOutlined />, label: '导出Excel',
                  disabled: !projectId,
                  onClick: async () => {
                    try {
                      const res = await testcaseIOApi.exportUi(projectId);
                      const url = URL.createObjectURL(new Blob([res.data]));
                      const a = document.createElement('a');
                      a.href = url; a.download = 'ui_testcases.xlsx';
                      a.click(); URL.revokeObjectURL(url);
                      message.success('导出成功');
                    } catch { message.error('导出失败'); }
                  },
                },
                {
                  key: 'import', icon: <ImportOutlined />, label: '导入Excel',
                  disabled: !projectId,
                  onClick: () => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.xlsx,.xls';
                    input.onchange = async (e) => {
                      const file = (e.target as HTMLInputElement).files?.[0];
                      if (!file) return;
                      try {
                        await testcaseIOApi.importUi(projectId, file);
                        message.success('导入成功');
                        fetchTestCases();
                        fetchModulesTree();
                      } catch { message.error('导入失败'); }
                    };
                    input.click();
                  },
                },
                {
                  key: 'template', icon: <DownloadOutlined />, label: '下载模板',
                  onClick: async () => {
                    try {
                      const res = await testcaseIOApi.templateUi();
                      const url = URL.createObjectURL(new Blob([res.data]));
                      const a = document.createElement('a');
                      a.href = url; a.download = 'ui_testcases_template.xlsx';
                      a.click(); URL.revokeObjectURL(url);
                    } catch { message.error('下载失败'); }
                  },
                },
              ],
            }}>
              <Button icon={<DownOutlined />} iconPlacement="end">更多</Button>
            </Dropdown>
          </Space>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={testCases}
          loading={loading || treeLoading}
          bordered
          size="small"
          rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
          style={{}}
          scroll={{ y: 'calc(100vh - 280px)' }}
        />
      </div>
    </div>

        <Modal
          title={editing ? '编辑UI用例' : '新建UI用例'}
          open={modalOpen}
          width={1000}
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
            <Form.Item name="name" label="用例名称" rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="target_url" label="默认目标URL">
              <Input placeholder="https://example.com" />
            </Form.Item>
            <Form.Item name="description" label="描述">
              <Input.TextArea rows={2} />
            </Form.Item>
            <Form.Item name="module" label="所属模块">
              <AutoComplete
                placeholder="输入模块路径，如：登录模块/密码登录"
                options={moduleOptions}
                allowClear
                filterOption={(inputValue, option) =>
                  option!.value.toUpperCase().indexOf(inputValue.toUpperCase()) !== -1
                }
              />
            </Form.Item>

            <Form.List name="steps">
              {(fields, { add, remove, move }) => (
                <>
                  {fields.map(({ key, name }, index) => (
                    <Card key={key} size="small" style={{ marginBottom: 8 }} title={`步骤 ${index + 1}`}
                      extra={
                        <Space>
                          {index > 0 && <Button type="link" size="small" onClick={() => move(index, index - 1)}>上移</Button>}
                          {index < fields.length - 1 && <Button type="link" size="small" onClick={() => move(index, index + 1)}>下移</Button>}
                          <Button type="link" size="small" danger onClick={() => remove(name)}>删除</Button>
                        </Space>
                      }
                    >
                      <Space align="baseline" wrap>
                        <Form.Item name={[name, 'action']} label="动作">
                          <Select style={{ width: 180 }} options={ACTION_OPTIONS} />
                        </Form.Item>
                        <Form.Item name={[name, 'description']} label="步骤说明">
                          <Input style={{ width: 160 }} placeholder="点击登录按钮" />
                        </Form.Item>
                        <Form.Item name={[name, 'selector']} label="选择器">
                          <Input style={{ width: 160 }} placeholder="#id 或 .class" />
                        </Form.Item>
                        <Form.Item name={[name, 'value']} label="值">
                          <Input style={{ width: 140 }} placeholder="输入值/URL" />
                        </Form.Item>
                      </Space>
                    </Card>
                  ))}
                  <Button type="dashed" onClick={() => add({ action: 'navigate', value: '', description: '', selector: '' })} block>
                    添加步骤
                  </Button>
                </>
              )}
            </Form.List>
          </Form>
        </Modal>

        <Modal
          title="版本历史"
          open={versionOpen}
          onCancel={() => setVersionOpen(false)}
          footer={null}
          width={700}
        >
          {versions.map((v, i) => (
            <Card key={i} size="small" style={{ marginBottom: 8 }} title={'v' + v.version_number + ' - ' + new Date(v.created_at).toLocaleString()}>
              <pre style={{ fontSize: 12, maxHeight: 200, overflow: 'auto', background: 'var(--color-bg-muted)', padding: 8, borderRadius: 8 }}>
                {JSON.stringify(v.snapshot, null, 2)}
              </pre>
            </Card>
          ))}
          {versions.length === 0 && <p style={{ color: 'var(--color-text-muted)', textAlign: 'center' }}>暂无版本记录</p>}
        </Modal>
    </div>
  );
}
