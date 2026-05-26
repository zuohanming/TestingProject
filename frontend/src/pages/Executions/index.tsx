/**
 * 执行历史页
 * - 筛选：按项目 + 用例类型过滤执行记录
 * - 运行测试弹窗：选择项目→类型→用例/套件→环境，提交到 Celery 队列
 * - 自动轮询：有待执行/运行中记录时每 3 秒刷新
 * - 报告对比：选择 2-5 条执行记录进行通过率对比
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Descriptions, Modal, Select, Space, Switch, Table, Tag, message } from 'antd';
import { SearchOutlined, PlayCircleOutlined, ReloadOutlined, SwapOutlined } from '@ant-design/icons';
import { apiTestCasesApi, environmentsApi, executionsApi, projectsApi, suitesApi, uiTestCasesApi, systemSettingsApi } from '../../api';
import type { ApiTestCase, Environment, Execution, Project, TestSuite, UiTestCase } from '../../types';

// 状态 → 颜色/中文标签映射
const STATUS_MAP: Record<string, { color: string; label: string }> = {
  pending: { color: 'default', label: '等待中' },
  running: { color: 'processing', label: '运行中' },
  passed: { color: 'success', label: '通过' },
  failed: { color: 'error', label: '失败' },
  error: { color: 'red', label: '异常' },
  cancelled: { color: 'default', label: '已取消' },
};

// 活跃状态（需要轮询刷新的状态）
const ACTIVE_STATUSES = ['pending', 'running'];

export default function Executions() {
  // 筛选状态
  const [projectId, setProjectId] = useState<number>(0);
  const [caseType, setCaseType] = useState<string>('');
  const [projects, setProjects] = useState<Project[]>([]);

  // 数据状态
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(false);

  // 运行弹窗状态
  const [runModalOpen, setRunModalOpen] = useState(false);
  const [runLoading, setRunLoading] = useState(false);
  const [runDataLoading, setRunDataLoading] = useState(false);
  const [runProjectId, setRunProjectId] = useState<number>(0);
  const [runCaseType, setRunCaseType] = useState<string>('api');
  const [apiCases, setApiCases] = useState<ApiTestCase[]>([]);
  const [uiCases, setUiCases] = useState<UiTestCase[]>([]);
  const [suites, setSuites] = useState<TestSuite[]>([]);
  const [envs, setEnvs] = useState<Environment[]>([]);
  const [runCaseId, setRunCaseId] = useState<number | undefined>(undefined);
  const [runSuiteId, setRunSuiteId] = useState<number | undefined>(undefined);
  const [runEnvId, setRunEnvId] = useState<number | undefined>(undefined);

  // 对比状态
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareData, setCompareData] = useState<Record<string, unknown> | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<number[]>([]);

  const navigate = useNavigate();
  const pollingRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const [headlessMode, setHeadlessMode] = useState(true);

  const fetchProjects = async () => {
    const res = await projectsApi.list();
    setProjects(Array.isArray(res.data) ? res.data : (res.data.items || []));
  };

  const fetchExecutions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await executionsApi.list(projectId, caseType || undefined);
      setExecutions(res.data.items || []);
    } finally {
      setLoading(false);
    }
  }, [projectId, caseType]);

  const hasActive = executions.some((e) => ACTIVE_STATUSES.includes(e.status));

  // 仅页面加载时获取数据
  useEffect(() => { fetchProjects(); }, []);
  useEffect(() => { fetchExecutions(); }, []);
  useEffect(() => {
    systemSettingsApi.get().then((res) => {
      const v = res.data.settings?.headless_mode;
      if (v !== undefined) setHeadlessMode(v === 'true');
    }).catch(() => {});
  }, []);

  // 自动轮询：有待执行/运行中的记录时每 3 秒刷新
  useEffect(() => {
    if (hasActive) {
      pollingRef.current = setInterval(fetchExecutions, 3000);
    } else {
      if (pollingRef.current) clearInterval(pollingRef.current);
    }
    return () => { if (pollingRef.current) clearInterval(pollingRef.current); };
  }, [hasActive, fetchExecutions]);

  const handleFilter = () => {
    fetchExecutions();
  };

  // 根据项目 ID 加载关联的用例、套件、环境列表
  const loadRunData = async (pid: number) => {
    if (!pid) return;
    setRunDataLoading(true);
    try {
      const [apiR, uiR, suiteR, envR] = await Promise.all([
        apiTestCasesApi.list(pid),
        uiTestCasesApi.list(pid),
        suitesApi.list(pid),
        environmentsApi.list(pid),
      ]);
      setApiCases(apiR.data.items || []);
      setUiCases(uiR.data.items || []);
      setSuites(suiteR.data.items || []);
      setEnvs(envR.data.items || []);
    } catch {
      message.error('加载项目数据失败');
    } finally {
      setRunDataLoading(false);
    }
  };

  const openRunModal = () => {
    const pid = projectId || 0;
    setRunProjectId(pid);
    setRunCaseType('api');
    setRunCaseId(undefined);
    setRunSuiteId(undefined);
    setRunEnvId(undefined);
    setApiCases([]);
    setUiCases([]);
    setSuites([]);
    setEnvs([]);
    setRunModalOpen(true);
    if (pid) loadRunData(pid);
  };

  const handleRunProjectChange = (val: number) => {
    setRunProjectId(val || 0);
    setRunCaseId(undefined);
    setRunSuiteId(undefined);
    setApiCases([]);
    setUiCases([]);
    setSuites([]);
    setEnvs([]);
    if (val) loadRunData(val);
  };

  // 提交测试执行：前端校验 → POST /api/v1/executions/run → Celery Worker 执行
  const handleRun = async () => {
    if (!runProjectId) { message.warning('请选择项目'); return; }
    if (runCaseType === 'suite' && !runSuiteId) { message.warning('请选择套件'); return; }
    if (runCaseType !== 'suite' && !runCaseId) { message.warning('请选择用例'); return; }
    setRunLoading(true);
    try {
      await executionsApi.run({
        project_id: runProjectId,
        case_type: runCaseType,
        case_id: runCaseType !== 'suite' ? runCaseId : undefined,
        suite_id: runCaseType === 'suite' ? runSuiteId : undefined,
        env_id: runEnvId || undefined,
      });
      message.success('测试已提交执行');
      setRunModalOpen(false);
      fetchExecutions();
    } catch {
      message.error('提交执行失败');
    } finally {
      setRunLoading(false);
    }
  };

  // 对比最多 5 条执行记录的通过率
  const handleCompare = async () => {
    if (selectedRowKeys.length < 2) { message.warning('请选择2条执行记录进行对比'); return; }
    const ids = selectedRowKeys.slice(0, 5);
    try {
      const res = await executionsApi.compare(ids);
      setCompareData(res.data);
      setCompareOpen(true);
    } catch { message.error('对比请求失败'); }
  };

  const fmtDate = (s: string) => {
    if (!s) return '-';
    const d = new Date(s);
    return d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  };

  const caseOptions = runCaseType === 'api'
    ? apiCases.map((c) => ({ label: `${c.name} [${c.method} ${c.url}]`, value: c.id }))
    : runCaseType === 'ui'
      ? uiCases.map((c) => ({ label: `${c.name} [${c.target_url}]`, value: c.id }))
      : suites.map((s) => ({ label: `${s.name} (${(s.case_ids || []).length}个用例)`, value: s.id }));

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 80 },
    {
      title: '类型', dataIndex: 'case_type', key: 'case_type', width: 80, align: 'center' as const,
      render: (v: string) => (v === 'suite' ? '套件' : v === 'ui' ? 'UI' : 'API'),
    },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 80, align: 'center' as const,
      render: (v: string) => <Tag color={STATUS_MAP[v]?.color}>{STATUS_MAP[v]?.label || v}</Tag>,
    },
    {
      title: '通过率', key: 'pass_rate', width: 100,
      render: (_: unknown, r: Execution) => {
        const result = r.result as Record<string, unknown> | undefined;
        if (r.status === 'pending' || r.status === 'running') return '-';
        if (r.case_type === 'suite') {
          const total = result?.total as number;
          const passed = result?.passed as number;
          if (!total || total === 0) return '-';
          const rate = Math.round((passed / total) * 100);
          return <span style={{ color: rate >= 80 ? 'var(--color-success)' : 'var(--color-error)' }}>{rate}%</span>;
        }
        return result?.passed ? <span style={{ color: 'var(--color-success)' }}>100%</span> : <span style={{ color: 'var(--color-error)' }}>0%</span>;
      },
    },
    {
      title: '开始时间', dataIndex: 'started_at', key: 'started_at', width: 160,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '创建时间', dataIndex: 'created_at', key: 'created_at', width: 160,
      render: (v: string) => fmtDate(v),
    },
    {
      title: '操作', key: 'actions', width: 240,
      render: (_: unknown, r: Execution) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => navigate(`/reports?id=${r.id}`)}>详情</Button>
          {ACTIVE_STATUSES.includes(r.status) && (
            <Button type="link" size="small" danger onClick={async () => {
              await executionsApi.cancel(r.id);
              message.success('已取消');
              fetchExecutions();
            }}>取消</Button>
          )}
          {(r.status === 'pending' || r.status === 'error') && (
            <Button type="link" size="small" style={{ color: 'var(--color-success)' }} onClick={async () => {
              await executionsApi.runDirect(r.id, headlessMode);
              message.success('已触发手动执行');
              fetchExecutions();
            }}>手动执行</Button>
          )}
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>执行历史</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            查看测试执行记录与结果
          </p>
        </div>
        <Space>
          <Button type="primary" icon={<PlayCircleOutlined />} onClick={openRunModal}>
            运行测试
          </Button>
          <Button icon={<SwapOutlined />} disabled={selectedRowKeys.length < 2} onClick={handleCompare}>
            对比报告
          </Button>
          <Button icon={<ReloadOutlined />} onClick={fetchExecutions}>刷新</Button>
          <span style={{ fontSize: 12, color: 'var(--color-text-secondary)' }}>
            <Switch size="small" checked={headlessMode} onChange={(v) => { setHeadlessMode(v); systemSettingsApi.update({ headless_mode: String(v) }).catch(() => {}); }} /> 无头模式
          </span>
        </Space>
      </div>
      <div style={{ marginBottom: 16, display: 'flex', gap: 12, alignItems: 'center' }}>
        <Select
          style={{ width: 200 }}
          placeholder="选择项目"
          value={projectId || undefined}
          onChange={(val: number) => setProjectId(val || 0)}
          options={[{ label: '全部项目', value: 0 }, ...projects.map((p) => ({ label: p.name, value: p.id }))]}
        />
        <Select
          style={{ width: 120 }}
          placeholder="用例类型"
          value={caseType || undefined}
          onChange={(val: string) => setCaseType(val || '')}
          options={[
            { label: '全部', value: '' },
            { label: 'API', value: 'api' },
            { label: 'UI', value: 'ui' },
            { label: '套件', value: 'suite' },
          ]}
        />
        <Button type="primary" icon={<SearchOutlined />} onClick={handleFilter}>筛选</Button>
      </div>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={executions}
        loading={loading}
        bordered
        size="small"
        rowClassName={(_, i) => i % 2 === 0 ? 'table-row-even' : 'table-row-odd'}
        style={{ fontSize: 13 }}
        rowSelection={{
          type: 'checkbox',
          selectedRowKeys,
          onChange: (keys) => setSelectedRowKeys(keys as number[]),
        }}
      />

      {/* 运行测试弹窗 */}
      <Modal
        title="运行测试"
        open={runModalOpen}
        onCancel={() => setRunModalOpen(false)}
        onOk={handleRun}
        confirmLoading={runLoading}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>所属项目 <span style={{ color: 'var(--color-error)' }}>*</span></div>
            <Select
              style={{ width: '100%' }}
              placeholder="选择项目"
              value={runProjectId || undefined}
              onChange={handleRunProjectChange}
              options={projects.map((p) => ({ label: p.name, value: p.id }))}
              getPopupContainer={(trigger) => trigger.parentElement || document.body}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>测试类型</div>
            <Select
              value={runCaseType}
              onChange={(val) => {
                setRunCaseType(val);
                setRunCaseId(undefined);
                setRunSuiteId(undefined);
              }}
              options={[
                { label: 'API 接口测试', value: 'api' },
                { label: 'UI 自动化测试', value: 'ui' },
                { label: '测试套件', value: 'suite' },
              ]}
              getPopupContainer={(trigger) => trigger.parentElement || document.body}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>
              {runCaseType === 'suite' ? '选择套件' : '选择用例'} <span style={{ color: 'var(--color-error)' }}>*</span>
            </div>
            <Select
              showSearch
              placeholder="请选择"
              optionFilterProp="label"
              value={runCaseType === 'suite' ? runSuiteId : runCaseId}
              onChange={(val) => {
                if (runCaseType === 'suite') {
                  setRunSuiteId(val);
                } else {
                  setRunCaseId(val);
                }
              }}
              options={caseOptions}
              notFoundContent={runProjectId ? (runDataLoading ? '加载中...' : '暂无数据') : '请先选择项目'}
              loading={runDataLoading}
              getPopupContainer={(trigger) => trigger.parentElement || document.body}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>选择环境（可选）</div>
            <Select
              allowClear
              placeholder="不选择则使用默认配置"
              value={runEnvId}
              onChange={(val) => setRunEnvId(val)}
              options={envs.map((e) => ({ label: `${e.name} (${e.base_url})`, value: e.id }))}
              loading={runDataLoading}
              getPopupContainer={(trigger) => trigger.parentElement || document.body}
            />
          </div>
        </div>
      </Modal>

      {/* 对比弹窗 */}
      <Modal
        title="报告对比"
        open={compareOpen}
        onCancel={() => { setCompareOpen(false); setCompareData(null); }}
        width={900}
        footer={null}
      >
        {compareData && (
          <div>
            <Card size="small" style={{ marginBottom: 16 }}>
              <Descriptions column={3} size="small">
                <Descriptions.Item label="通过率差异">
                  <Tag color={(compareData.pass_rate_diff as number) > 0 ? 'success' : 'error'}>
                    {(compareData.pass_rate_diff as number) > 0 ? '+' : ''}{compareData.pass_rate_diff as number}%
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="最佳">#{compareData.best_id as number}</Descriptions.Item>
                <Descriptions.Item label="最差">#{compareData.worst_id as number}</Descriptions.Item>
              </Descriptions>
            </Card>
            <Table
              rowKey="id"
              dataSource={compareData.executions as Array<Record<string, unknown>>}
              columns={[
                { title: '执行ID', dataIndex: 'id', key: 'id', width: 80 },
                { title: '类型', dataIndex: 'case_type', key: 'case_type', width: 80 },
                { title: '状态', dataIndex: 'status', key: 'status', width: 80,
                  render: (v: string) => <Tag>{v}</Tag>
                },
                { title: '用例总数', dataIndex: 'total', key: 'total', width: 80 },
                { title: '通过', dataIndex: 'passed', key: 'passed', width: 80,
                  render: (v: number) => <span style={{color:'var(--color-success)'}}>{v}</span>
                },
                { title: '失败', dataIndex: 'failed', key: 'failed', width: 80,
                  render: (v: number) => <span style={{color:'var(--color-error)'}}>{v}</span>
                },
                { title: '通过率', dataIndex: 'pass_rate', key: 'pass_rate', width: 90,
                  render: (v: number) => (
                    <span style={{color: v >= 80 ? 'var(--color-success)' : 'var(--color-error)', fontWeight: 600}}>{v}%</span>
                  )
                },
                { title: '耗时', dataIndex: 'duration_ms', key: 'duration_ms', width: 100,
                  render: (v: number | null) => v != null ? `${v}ms` : '-'
                },
                { title: '执行时间', dataIndex: 'started_at', key: 'started_at', width: 170,
                  render: (v: string) => v ? new Date(v).toLocaleString() : '-'
                },
              ]}
              pagination={false}
              size="small"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
