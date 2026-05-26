/**
 * API 接口用例页 — 左侧项目树 + 右侧用例表格 CRUD
 * 布局参照 UiTestCases 页面
 */
import { useEffect, useState, useCallback, useMemo } from 'react';
import { Button, Card, Dropdown, Form, Input, Modal, Select, Space, Table, Tree, message } from 'antd';
import { SearchOutlined, DownOutlined, ExportOutlined, ImportOutlined, DownloadOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { apiTestCasesApi, executionsApi, projectsApi, testcaseIOApi, versionsApi } from '../../api';
import type { ApiTestCase, Project } from '../../types';
import { parseCurl } from '../../utils/curlParser';

export default function ApiTestCases() {
  const [projectId, setProjectId] = useState<number>(0);
  const [filterName, setFilterName] = useState('');
  const [projects, setProjects] = useState<Project[]>([]);
  const [testCases, setTestCases] = useState<ApiTestCase[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ApiTestCase | null>(null);
  const [form] = Form.useForm();
  const [versionOpen, setVersionOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [selectedTreeKey, setSelectedTreeKey] = useState<string>('all');
  const [curlModalOpen, setCurlModalOpen] = useState(false);
  const [curlText, setCurlText] = useState('');

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    const items = Array.isArray(res.data) ? res.data : (res.data.items || []);
    setProjects(items);
  };

  const fetchTestCases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiTestCasesApi.list(projectId, filterName || undefined);
      setTestCases(res.data.items || []);
    } finally {
      setLoading(false);
    }
  }, [projectId, filterName]);

  useEffect(() => { fetchProjects(); }, []);
  useEffect(() => { fetchTestCases(); }, [fetchTestCases]);

  const treeData = useMemo(() => {
    const nodes: any[] = [
      { key: 'all', title: '全部用例', isLeaf: true },
    ];
    for (const p of projects) {
      nodes.push({ key: `p_${p.id}`, title: p.name, isLeaf: true });
    }
    return nodes;
  }, [projects]);

  const handleTreeSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) return;
    const key = selectedKeys[0] as string;
    setSelectedTreeKey(key);
    if (key === 'all') {
      setProjectId(0);
    } else if (key.startsWith('p_')) {
      setProjectId(parseInt(key.replace('p_', '')));
    }
  };

  const parseJsonField = (v: unknown, fallback: Record<string, unknown>) => {
    if (v === undefined || v === null || v === '') return fallback;
    if (typeof v === 'object') return v as Record<string, unknown>;
    try { return JSON.parse(v as string); } catch { return fallback; }
  };

  const handleSubmit = async () => {
    const raw = form.getFieldsValue();
    const pid = editing ? editing.project_id : raw.project_id;
    if (!pid) { message.warning('请选择项目'); return; }
    const values = {
      ...raw,
      headers: parseJsonField(raw.headers, {}),
      params: parseJsonField(raw.params, {}),
      body: parseJsonField(raw.body, {}),
      variables: parseJsonField(raw.variables, {}),
    };
    try {
      if (editing) {
        await apiTestCasesApi.update(pid, editing.id, values);
        message.success('更新成功');
      } else {
        await apiTestCasesApi.create(pid, values);
        message.success('创建成功');
      }
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      fetchTestCases();
    } catch {
      message.error('操作失败');
    }
  };

  const openVersions = async (pid: number, tcId: number) => {
    try {
      const res = await versionsApi.listApi(pid, tcId);
      setVersions(res.data);
    } catch { message.error('获取版本记录失败'); }
    setVersionOpen(true);
  };

  const handleDelete = async (pid: number, id: number) => {
    await apiTestCasesApi.remove(pid, id);
    message.success('已删除');
    fetchTestCases();
  };

  const doParseCurl = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) { message.warning('请粘贴 curl 命令'); return; }
    if (!/^curl\s/i.test(trimmed)) { message.warning('仅支持 curl 格式命令'); return; }
    try {
      const parsed = parseCurl(trimmed);
      if (!parsed.url) { message.warning('未能从 curl 中提取到 URL'); return; }
      form.setFieldsValue({
        method: parsed.method,
        url: parsed.url,
        headers: Object.keys(parsed.headers).length > 0 ? JSON.stringify(parsed.headers, null, 2) : '',
        params: Object.keys(parsed.params).length > 0 ? JSON.stringify(parsed.params, null, 2) : '',
        body: parsed.body || '',
      });
      setCurlModalOpen(false);
      setCurlText('');
      setEditing(null);
      setModalOpen(true);
      message.success('curl 已解析，请补充用例名称等信息后保存');
    } catch { message.error('curl 解析失败，请检查格式'); }
  };

  const handleCurlImport = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && /^curl\s/i.test(text.trim())) {
        doParseCurl(text);
        return;
      }
    } catch { /* 剪贴板不可用，打开手动粘贴 Modal */ }
    setCurlText('');
    setCurlModalOpen(true);
  };

  const fmtDate = (s: string) => {
    const d = new Date(s);
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const selectedProjectName = projectId ? projects.find((p) => p.id === projectId)?.name : '';

  const columns = [
    { title: '用例名称', dataIndex: 'name', key: 'name', width: 160, ellipsis: true },
    { title: '方法', dataIndex: 'method', key: 'method', width: 80, align: 'center' as const },
    { title: 'URL', dataIndex: 'url', key: 'url', width: 220, ellipsis: true },
    {
      title: '断言', key: 'assertions', width: 60, align: 'center' as const,
      render: (_: unknown, r: ApiTestCase) => (r.assertions || []).length,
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
      render: (_: unknown, r: ApiTestCase) => (
        <Space size={0}>
          <Button type="link" size="small" icon={<PlayCircleOutlined />} onClick={async () => {
            try {
              await executionsApi.run({ project_id: r.project_id, case_type: 'api', case_id: r.id });
              message.success('已提交执行');
            } catch { message.error('提交执行失败'); }
          }}>执行</Button>
          <Button type="link" size="small" onClick={() => {
            setEditing(r);
            form.setFieldsValue({
              ...r,
              headers: typeof r.headers === 'object' ? JSON.stringify(r.headers, null, 2) : (r.headers || ''),
              params: typeof r.params === 'object' ? JSON.stringify(r.params, null, 2) : (r.params || ''),
              body: typeof r.body === 'object' ? JSON.stringify(r.body, null, 2) : (r.body || ''),
              variables: typeof r.variables === 'object' ? JSON.stringify(r.variables, null, 2) : (r.variables || ''),
            });
            setModalOpen(true);
          }}>编辑</Button>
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
          <h2>接口用例</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            按项目与模块维护 API 自动化测试用例
          </p>
        </div>
      </div>
    <div className="page-split">
      {/* 左侧：项目树 */}
      <Card
        size="small"
        title="项目"
        style={{ width: 240, flexShrink: 0, overflow: 'auto' }}
        styles={{ body: { padding: 8 } }}
      >
        <Tree
          treeData={treeData}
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
            {selectedProjectName && <span style={{ color: 'var(--color-text-secondary)' }}>{selectedProjectName}</span>}
            <Button type="primary" onClick={() => { setEditing(null); form.resetFields(); setModalOpen(true); }}>
              新建接口用例
            </Button>
            <Button icon={<ImportOutlined />} onClick={handleCurlImport}>
              从剪贴板导入
            </Button>
            <Dropdown menu={{
              items: [
                {
                  key: 'export', icon: <ExportOutlined />, label: '导出Excel',
                  disabled: !projectId,
                  onClick: async () => {
                    try {
                      const res = await testcaseIOApi.exportApi(projectId);
                      const url = URL.createObjectURL(new Blob([res.data]));
                      const a = document.createElement('a');
                      a.href = url; a.download = 'api_testcases.xlsx';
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
                        await testcaseIOApi.importApi(projectId, file);
                        message.success('导入成功');
                        fetchTestCases();
                      } catch { message.error('导入失败'); }
                    };
                    input.click();
                  },
                },
                {
                  key: 'template', icon: <DownloadOutlined />, label: '下载模板',
                  onClick: async () => {
                    try {
                      const res = await testcaseIOApi.templateApi();
                      const url = URL.createObjectURL(new Blob([res.data]));
                      const a = document.createElement('a');
                      a.href = url; a.download = 'api_testcases_template.xlsx';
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
          loading={loading}
          bordered
          size="small"
          rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
          style={{}}
          scroll={{ y: 'calc(100vh - 240px)' }}
        />
      </div>
    </div>

        <Modal
          title={editing ? '编辑接口用例' : '新建接口用例'}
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
            <Form.Item name="description" label="描述">
              <Input.TextArea rows={2} />
            </Form.Item>
            <Space style={{ width: '100%' }}>
              <Form.Item name="method" label="请求方法">
                <Select style={{ width: 120 }} options={['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => ({ label: m, value: m }))} />
              </Form.Item>
              <Form.Item name="url" label="请求URL" style={{ flex: 1 }}>
                <Input placeholder="/api/example" />
              </Form.Item>
            </Space>
            <Form.Item name="params" label="查询参数 (JSON)">
              <Input.TextArea rows={2} placeholder='{"page": 1}' />
            </Form.Item>
            <Form.Item name="headers" label="请求头 (JSON)">
              <Input.TextArea rows={2} placeholder='{"Content-Type": "application/json"}' />
            </Form.Item>
            <Form.Item name="body" label="请求体 (JSON)">
              <Input.TextArea rows={3} placeholder='{"key": "value"}' />
            </Form.Item>
            <Form.Item name="variables" label="变量 (JSON)" extra="在 URL / Headers / Body 中使用 {{变量名}} 引用，运行时自动替换">
              <Input.TextArea rows={2} placeholder='{"token":"xxx","uid":"{{uuid}}"}' />
            </Form.Item>
            <Form.List name="assertions">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name }) => (
                    <Space key={key} align="baseline">
                      <Form.Item name={[name, 'type']} label="类型">
                        <Select style={{ width: 120 }} options={[
                          { label: '状态码', value: 'status_code' },
                          { label: 'JSON路径', value: 'json_path' },
                          { label: '响应头', value: 'header' },
                        ]} />
                      </Form.Item>
                      <Form.Item name={[name, 'path']} label="路径">
                        <Input style={{ width: 160 }} placeholder="$.data.code" />
                      </Form.Item>
                      <Form.Item name={[name, 'operator']} label="操作符">
                        <Select style={{ width: 100 }} options={[
                          { label: '存在', value: 'exists' },
                          { label: '等于', value: 'equals' },
                          { label: '包含', value: 'contains' },
                        ]} />
                      </Form.Item>
                      <Form.Item name={[name, 'value']} label="期望值">
                        <Input style={{ width: 120 }} />
                      </Form.Item>
                      <Button type="link" danger onClick={() => remove(name)}>删除</Button>
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add()} block>添加断言</Button>
                </>
              )}
            </Form.List>
            <Form.List name="extract_rules">
              {(fields, { add, remove }) => (
                <>
                  {fields.map(({ key, name }) => (
                    <Space key={key} align="baseline">
                      <Form.Item name={[name, 'name']} label="变量名" rules={[{ required: true }]}>
                        <Input style={{ width: 120 }} placeholder="token" />
                      </Form.Item>
                      <Form.Item name={[name, 'source']} label="来源">
                        <Select style={{ width: 130 }} options={[
                          { label: '响应体', value: 'response_body' },
                          { label: '响应头', value: 'response_headers' },
                          { label: '状态码', value: 'status_code' },
                        ]} />
                      </Form.Item>
                      <Form.Item name={[name, 'path']} label="路径" extra="JSONPath / Header名">
                        <Input style={{ width: 180 }} placeholder="$.data.token" />
                      </Form.Item>
                      <Button type="link" danger onClick={() => remove(name)}>删除</Button>
                    </Space>
                  ))}
                  <Button type="dashed" onClick={() => add({ source: 'response_body' })} block>
                    添加提取规则
                  </Button>
                </>
              )}
            </Form.List>
          </Form>
        </Modal>

        <Modal
          title="从 curl 导入"
          open={curlModalOpen}
          onCancel={() => { setCurlModalOpen(false); setCurlText(''); }}
          onOk={() => doParseCurl(curlText)}
          okText="解析并填充表单"
          width={700}
        >
          <Input.TextArea
            rows={12}
            placeholder="在此粘贴 curl 命令，例如：&#10;curl -X POST 'https://api.example.com/users' \&#10;  -H 'Content-Type: application/json' \&#10;  -d '{\&quot;name\&quot;:\&quot;test\&quot;}'"
            value={curlText}
            onChange={(e) => setCurlText(e.target.value)}
            style={{ fontFamily: 'Consolas, Monaco, monospace', fontSize: 13 }}
          />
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
