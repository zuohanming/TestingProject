/**
 * 模块管理页 — 左侧项目-模块树 + 右侧模块表格 CRUD
 * 布局参照 UiTestCases 页面
 */
import { useEffect, useState, useMemo } from 'react';
import { Button, Card, Input, Modal, Popconfirm, Space, Table, Tree, message } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { projectsApi, uiTestCasesApi } from '../../api';
import type { Project, ModuleTreeNode } from '../../types';

interface ModuleTableRow {
  key: string;
  path: string;
  usageCount: number;
}

export default function Modules() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [treeData, setTreeData] = useState<ModuleTreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedTreeKey, setSelectedTreeKey] = useState<string>('all');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [filterText, setFilterText] = useState('');
  const [addValue, setAddValue] = useState('');
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const fetchProjects = async () => {
    try {
      const res = await projectsApi.list();
      setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
    } catch { /* ignore */ }
  };

  const fetchModulesTree = async () => {
    setTreeLoading(true);
    try {
      const res = await uiTestCasesApi.getModulesTree(0);
      setTreeData(res.data || []);
    } catch { message.error('获取模块树失败'); }
    finally { setTreeLoading(false); }
  };

  useEffect(() => { fetchProjects(); fetchModulesTree(); }, []);

  const currentModules: string[] = useMemo(() => {
    if (!selectedProjectId) return [];
    const proj = projects.find((p) => p.id === selectedProjectId);
    return proj?.modules || [];
  }, [selectedProjectId, projects]);

  const tableModules: ModuleTableRow[] = useMemo(() => {
    if (!selectedProjectId) return [];
    const projNode = treeData.find((n) => n.key === `p_${selectedProjectId}`);
    if (!projNode?.children) return [];
    const rows: ModuleTableRow[] = [];
    for (const child of projNode.children) {
      if (child.type === 'module' && child.module && !child.key.endsWith('__unassigned__')) {
        rows.push({ key: child.module, path: child.module, usageCount: child.count || 0 });
      }
    }
    // 补充 tree 中没有的预定义模块（无关联用例的情况）
    const treePaths = new Set(rows.map((r) => r.path));
    for (const m of currentModules) {
      if (!treePaths.has(m)) {
        rows.push({ key: m, path: m, usageCount: 0 });
      }
    }
    rows.sort((a, b) => a.path.localeCompare(b.path));
    return rows;
  }, [selectedProjectId, treeData, currentModules]);

  const filteredModules = useMemo(() => {
    if (!filterText) return tableModules;
    const kw = filterText.toLowerCase();
    return tableModules.filter((r) => r.path.toLowerCase().includes(kw));
  }, [tableModules, filterText]);

  const handleTreeSelect = (selectedKeys: React.Key[]) => {
    if (selectedKeys.length === 0) return;
    const key = selectedKeys[0] as string;
    setSelectedTreeKey(key);
    setAddValue('');

    if (key === 'all') {
      setSelectedProjectId(null);
    } else if (key.startsWith('p_') && !key.includes('_m_')) {
      setSelectedProjectId(parseInt(key.replace('p_', '')));
    } else if (key.includes('_m_')) {
      const idx = key.indexOf('_m_');
      setSelectedProjectId(parseInt(key.substring(0, idx).replace('p_', '')));
    }
  };

  const saveModules = async (newModules: string[]) => {
    if (!selectedProjectId) return;
    setSaving(true);
    try {
      await projectsApi.update(selectedProjectId, { modules: newModules });
      setProjects((prev) => prev.map((p) => p.id === selectedProjectId ? { ...p, modules: newModules } : p));
      message.success('模块已保存');
    } catch { message.error('保存失败'); }
    finally { setSaving(false); }
  };

  const handleAdd = () => {
    const v = addValue.trim();
    if (!v) return;
    if (currentModules.includes(v)) { message.warning('模块路径已存在'); return; }
    saveModules([...currentModules, v]).then(() => {
      setAddValue('');
      fetchModulesTree();
    });
  };

  const handleDelete = (modPath: string) => {
    saveModules(currentModules.filter((m) => m !== modPath)).then(() => {
      fetchModulesTree();
    });
  };

  const handleBatchAdd = () => {
    const lines = batchText.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) { message.warning('请输入模块路径'); return; }
    const existing = new Set(currentModules);
    const toAdd = lines.filter((l) => !existing.has(l));
    if (toAdd.length === 0) { message.info('所有输入的模块路径已存在'); setBatchText(''); setBatchOpen(false); return; }
    const skipped = lines.length - toAdd.length;
    saveModules([...currentModules, ...toAdd]).then(() => {
      setBatchText('');
      setBatchOpen(false);
      fetchModulesTree();
      if (skipped > 0) message.info(`已跳过 ${skipped} 个已存在的模块`);
    });
  };

  const columns = [
    {
      title: '模块路径', dataIndex: 'path', key: 'path', ellipsis: true,
    },
    {
      title: '关联用例数', dataIndex: 'usageCount', key: 'usageCount', width: 110, align: 'center' as const,
      render: (v: number) => <span style={{ color: v > 0 ? 'var(--color-primary)' : 'var(--color-text-muted)' }}>{v}</span>,
    },
    {
      title: '操作', key: 'actions', width: 80, align: 'center' as const,
      render: (_: unknown, r: ModuleTableRow) => (
        <Popconfirm
          title={r.usageCount > 0 ? `有 ${r.usageCount} 个用例关联此模块，删除后它们将变为未分类，确认删除？` : '确认删除此模块？'}
          onConfirm={() => handleDelete(r.path)}
        >
          <Button type="link" size="small" danger>删除</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>模块管理</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            维护项目模块树，辅助用例归类与筛选
          </p>
        </div>
      </div>
    <div className="page-split">
      {/* 左侧：项目-模块树 */}
      <Card
        size="small"
        title="项目模块"
        style={{ width: 260, flexShrink: 0, overflow: 'auto' }}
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
              placeholder="搜索模块路径"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
            />
            {selectedProjectId && (
              <Button icon={<PlusOutlined />} onClick={() => setBatchOpen(true)}>
                批量添加
              </Button>
            )}
          </Space>
          <span style={{ color: 'var(--color-text-secondary)' }}>
            {selectedProject ? `${selectedProject.name} — ` : ''}{tableModules.length} 个模块
          </span>
        </div>

        <Table
          rowKey="key"
          columns={columns}
          dataSource={filteredModules}
          loading={treeLoading || saving}
          bordered
          size="small"
          rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
          pagination={false}
          style={{}}
          scroll={{ y: 'calc(100vh - 350px)' }}
          locale={{ emptyText: selectedProjectId ? '暂无预定义模块，请添加' : '请从左侧选择一个项目' }}
        />

        {selectedProjectId && (
          <div style={{ marginTop: 12, display: 'flex', gap: 8 }}>
            <Input
              placeholder="输入模块路径，如：登录模块/密码登录"
              value={addValue}
              onChange={(e) => setAddValue(e.target.value)}
              onPressEnter={handleAdd}
              style={{ flex: 1 }}
            />
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd} loading={saving}>
              添加模块
          </Button>
        </div>
      )}
      </div>
    </div>

        <Modal
          title="批量添加模块"
          open={batchOpen}
          onOk={handleBatchAdd}
          onCancel={() => { setBatchOpen(false); setBatchText(''); }}
          confirmLoading={saving}
        >
          <Input.TextArea
            rows={8}
            placeholder={'每行一个模块路径\n登录模块/密码登录\n登录模块/短信登录\n订单模块/创建订单'}
            value={batchText}
            onChange={(e) => setBatchText(e.target.value)}
          />
          <div style={{ marginTop: 8, color: 'var(--color-text-muted)', fontSize: 12 }}>
            每行一个模块路径，已存在的模块将被自动跳过
          </div>
        </Modal>
    </div>
  );
}
